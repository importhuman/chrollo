from __future__ import annotations

import logging
import shutil
import sqlite3
import sys
import tempfile
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import (
    BackgroundTasks,
    Depends,
    FastAPI,
    File,
    Form,
    HTTPException,
    Request,
    Response,
    UploadFile,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend.app import config
from backend.app.database import connect
from backend.app.middleware.auth import (
    SESSION_COOKIE_NAME,
    AuthenticatedUser,
    require_user,
)
from backend.app.middleware.security import SecurityMiddleware
from backend.app.schemas import (
    AssistantResponse,
    AuthStatusResponse,
    Book,
    BulkDeleteRequest,
    BulkMetadataRequest,
    ConfigResponse,
    CreateBookRequest,
    DetectionResult,
    DraftResponse,
    DraftVerificationRequest,
    DraftVerificationResponse,
    LoginRequest,
    MetadataVocabularyEntry,
    MetadataVocabularyResponse,
    PasswordChangeRequest,
    PasswordResetConfirmRequest,
    PasswordResetRequest,
    PersistDraftRequest,
    PersistDraftResponse,
    RevokeSessionRequest,
    SignupRequest,
    UpdateBookRequest,
    VerifyRequest,
)
from backend.app.services import auth as auth_service
from backend.app.services import metadata as metadata_service
from backend.app.services import users
from backend.app.services.assistant import run_assistant_turn, sanitize_message
from backend.app.services.auth_helpers import (
    _consume_revoke_token,
    _future_iso,
    _set_session_cookie,
    _store_revoke_token,
    _token_expired,
)
from backend.app.services.conversations import (
    ConversationError,
    ConversationExpiredError,
    ConversationNotFoundError,
    ConversationState,
    cleanup_expired_conversations,
    list_conversations,
    load_conversation,
    persist_conversation,
)
from backend.app.services.detection import detect_books
from backend.app.services.drafts import create_draft, delete_draft, load_draft
from backend.app.services.enrichment import (
    clear_verification_record,
    enrich_books,
    fetch_cover,
    get_verification_record,
    mark_verification_complete,
    mark_verification_failed,
    mark_verification_pending,
)
from backend.app.services.library import (
    delete_book as library_delete_book,
)
from backend.app.services.library import (
    get_book as library_get_book,
)
from backend.app.services.library import (
    list_books as list_library_books,
)
from backend.app.services.library import (
    update_book as library_update_book,
)
from backend.app.services.persistence import persist_book, persist_detection_success

ALLOWED_ORIGINS = ["http://localhost:5173"]
USER_DATA_ROOT = Path(config.get_conversations_dir()).parent / "users"
DEFAULT_USER_MESSAGE = "Please identify the books in this image."
CHAT_IMAGE_DEP = File(...)
ASSISTANT_IMAGES_DEP = File(default=None)


_log = logging.getLogger(__name__)


def _user_drafts_directory(user_id: int) -> Path:
    path = USER_DATA_ROOT / str(user_id) / "drafts"
    path.mkdir(parents=True, exist_ok=True)
    return path


def _user_conversations_directory(user_id: int) -> Path:
    path = USER_DATA_ROOT / str(user_id) / "conversations"
    path.mkdir(parents=True, exist_ok=True)
    return path


def _user_conversation_assets_root(user_id: int) -> Path:
    path = USER_DATA_ROOT / str(user_id) / "conversation-assets"
    path.mkdir(parents=True, exist_ok=True)
    return path


def _user_conversation_assets_directory(user_id: int, conversation_id: str) -> Path:
    path = _user_conversation_assets_root(user_id) / conversation_id
    path.mkdir(parents=True, exist_ok=True)
    return path


def _append_conversation_message(user_id: int, conversation_id: str, message: dict[str, str]) -> None:
    if not conversation_id:
        return
    try:
        conversations_dir = _user_conversations_directory(user_id)
        state = load_conversation(
            conversations_dir,
            conversation_id,
            config.get_conversation_ttl_seconds(),
            refresh=False,
        )
    except ConversationError as exc:
        _log.debug("Unable to append conversation message: %s", exc)
        return
    state.messages.append(message)
    persist_conversation(conversations_dir, state)


def _attach_assets_to_last_user_message(
    state: ConversationState,
    attachments: list[dict[str, str | None]],
) -> None:
    if not attachments:
        return
    for message in reversed(state.messages):
        if message.get("role") == "user":
            message["attachments"] = attachments
            return


def _store_conversation_assets(
    *,
    user_id: int,
    conversation_id: str,
    assets: list[dict[str, Any]],
) -> list[dict[str, str | None]]:
    if not assets:
        return []
    attachments: list[dict[str, str | None]] = []
    assets_dir = _user_conversation_assets_directory(user_id, conversation_id)
    for asset in assets:
        suffix = Path(asset.get("filename") or "").suffix or ".jpg"
        stored_name = f"{uuid.uuid4().hex}{suffix}"
        target = assets_dir / stored_name
        target.write_bytes(asset["bytes"])
        attachments.append(
            {
                "url": f"/assistant-images/{conversation_id}/{stored_name}",
                "filename": asset.get("filename") or stored_name,
                "content_type": asset.get("content_type"),
            }
        )
    return attachments


REQUIRE_USER_DEP = Depends(require_user)


def _verification_key(user_id: int, draft_id: str) -> str:
    return f"{user_id}:{draft_id}"


def _user_id_from_key(storage_key: str) -> int | None:
    try:
        user_id_str, _ = storage_key.split(":", 1)
        return int(user_id_str)
    except ValueError:
        return None


def _execute_verification(storage_key: str, books: list[Book], conversation_id: str) -> None:
    user_id = _user_id_from_key(storage_key)
    try:
        outcome = enrich_books(books)
        summary = None
        enriched_books: list[Book]
        if isinstance(outcome, dict):
            enriched_books = outcome.get("books", books)
            summary = outcome.get("changes")
        else:
            enriched_books = books
        mark_verification_complete(storage_key, enriched_books, summary)
        if user_id is not None:
            summary_message = summary or "Verification complete."
            _append_conversation_message(
                user_id,
                conversation_id,
                {"role": "assistant", "content": summary_message},
            )
            _append_conversation_message(
                user_id,
                conversation_id,
                {"role": "assistant", "content": "Review or Save?"},
            )
    except Exception as exc:
        _log.exception("Draft verification failed", exc_info=exc)
        mark_verification_failed(storage_key, str(exc))
        if user_id is not None:
            _append_conversation_message(
                user_id,
                conversation_id,
                {"role": "assistant", "content": f"Verification failed: {exc}"},
            )


def _invalid_credentials_response() -> AuthStatusResponse:
    return AuthStatusResponse(
        status="invalid_credentials",
        message="Invalid credentials",
    )


@asynccontextmanager
async def _lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Validate required config before the app starts serving."""
    _log.info(
        "Startup config auth_mode=%s auth_verification_required=%s",
        config.get_auth_mode(),
        config.get_auth_verification_required(),
    )
    try:
        if config.get_auth_mode() == "enabled":
            config.get_password_pepper()
        if not config.get_local_llm_url() and not config.get_llm_api_key():
            raise RuntimeError("LLM_API_KEY must be set in the environment.")
    except RuntimeError as exc:
        _log.fatal("FATAL: %s", exc)
        # Suppress traceback so only the FATAL line is visible,
        # then raise SystemExit so the reloader shuts down cleanly.
        sys.tracebacklimit = 0
        raise SystemExit(1) from None
    yield


def _create_covers_subapp() -> FastAPI:
    covers_dir = Path(config.get_covers_dir())
    covers_dir.mkdir(parents=True, exist_ok=True)

    covers_app = FastAPI(
        dependencies=[Depends(require_user)],
        openapi_url=None,
        docs_url=None,
        redoc_url=None,
    )

    @covers_app.middleware("http")
    async def _covers_auth(request: Request, call_next):
        try:
            require_user(request, Response())
        except HTTPException as exc:
            detail = exc.detail if isinstance(exc.detail, str) else None
            return Response(status_code=exc.status_code, content=detail)
        return await call_next(request)

    @covers_app.middleware("http")
    async def _covers_guard(request: Request, call_next):
        if not request.url.path.endswith(".jpg"):
            return Response(status_code=404)

        # Extract filename from path like /covers/9780783897868.jpg -> 9780783897868.jpg
        filename = request.url.path.split("/")[-1]
        file_path = covers_dir / filename
        if not file_path.exists():
            return Response(status_code=404)

        response = await call_next(request)
        return response

    covers_app.mount("/", StaticFiles(directory=str(covers_dir), html=False))

    return covers_app


def _create_conversation_assets_subapp() -> FastAPI:
    assets_app = FastAPI(
        dependencies=[Depends(require_user)],
        openapi_url=None,
        docs_url=None,
        redoc_url=None,
    )

    @assets_app.get("/{conversation_id}/{filename}")
    def get_conversation_asset(
        conversation_id: str,
        filename: str,
        user: AuthenticatedUser = REQUIRE_USER_DEP,
    ) -> Response:
        conversations_dir = _user_conversations_directory(user.user_id)
        ttl_seconds = config.get_conversation_ttl_seconds()
        try:
            load_conversation(
                conversations_dir,
                conversation_id,
                ttl_seconds,
                refresh=False,
            )
        except ConversationNotFoundError:
            return Response(status_code=404)
        except ConversationExpiredError:
            return Response(status_code=410)

        safe_filename = Path(filename).name
        assets_dir = _user_conversation_assets_directory(user.user_id, conversation_id)
        asset_path = assets_dir / safe_filename
        if not asset_path.exists():
            return Response(status_code=404)
        return FileResponse(asset_path)

    return assets_app


def create_app() -> FastAPI:
    log_level = config.get_log_level()
    logging.basicConfig(level=log_level)
    logging.getLogger().setLevel(log_level)
    app = FastAPI(lifespan=_lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=ALLOWED_ORIGINS,
        allow_methods=["*"],
        allow_headers=["*"],
        allow_credentials=True,
    )
    app.add_middleware(SecurityMiddleware, allowed_tools=config.get_allowed_tools())

    @app.get("/api/config", response_model=ConfigResponse)
    def get_config() -> ConfigResponse:
        return ConfigResponse(
            auth_mode=config.get_auth_mode(),
            auth_verification_required=config.get_auth_verification_required(),
        )

    @app.get("/api/books")
    def get_books(
        status: str | None = None,
        tag: str | None = None,
        user: AuthenticatedUser = REQUIRE_USER_DEP,
    ) -> list[Book]:
        return list_library_books(status=status, tag=tag, user_id=user.user_id)

    @app.put("/api/books/{book_id}", response_model=Book)
    def update_book(
        book_id: int,
        request: UpdateBookRequest,
        user: AuthenticatedUser = REQUIRE_USER_DEP,
    ) -> Book:
        book = library_update_book(
            book_id,
            title=request.title,
            author=request.author,
            isbn=request.isbn,
            notes=request.notes,
            reading_status=request.reading_status,
            tags=request.tags,
            genres=request.genres,
            user_id=user.user_id,
        )
        if book is None:
            raise HTTPException(status_code=404, detail="Book not found")
        return book

    @app.delete("/api/books/{book_id}", status_code=204)
    def delete_book(
        book_id: int,
        user: AuthenticatedUser = REQUIRE_USER_DEP,
    ) -> None:
        deleted = library_delete_book(book_id, user_id=user.user_id)
        if deleted == 0:
            raise HTTPException(status_code=404, detail="Book not found")

    @app.delete("/api/books", status_code=204)
    def delete_books(
        request: BulkDeleteRequest,
        user: AuthenticatedUser = REQUIRE_USER_DEP,
    ) -> None:
        for book_id in request.ids:
            library_delete_book(book_id, user_id=user.user_id)

    @app.patch("/api/books/bulk-metadata", response_model=list[Book])
    def bulk_update_metadata(
        request: BulkMetadataRequest,
        user: AuthenticatedUser = REQUIRE_USER_DEP,
    ) -> list[Book]:
        updated_books = []
        for book_id in request.book_ids:
            current = library_get_book(book_id, user_id=user.user_id)
            if not current:
                continue

            # Handle tags
            current_tags = list(current.metadata.tags)
            if request.remove_tags:
                current_tags = [t for t in current_tags if t not in request.remove_tags]
            if request.add_tags:
                current_tags = list(set(current_tags + request.add_tags))

            # Handle genres
            current_genres = list(current.metadata.genres)
            if request.remove_genres:
                current_genres = [g for g in current_genres if g not in request.remove_genres]
            if request.add_genres:
                current_genres = list(set(current_genres + request.add_genres))

            updated = library_update_book(
                book_id,
                title=current.title,
                author=current.author,
                isbn=current.isbn,
                notes=current.notes,
                reading_status=(
                    request.set_status if request.set_status is not None else current.metadata.reading_status
                ),
                tags=current_tags,
                genres=current_genres,
                user_id=user.user_id,
            )
            if updated:
                updated_books.append(updated)

        return updated_books

    @app.post("/api/books", response_model=Book, status_code=201)
    def create_book(
        request: CreateBookRequest,
        user: AuthenticatedUser = REQUIRE_USER_DEP,
    ) -> Book:
        # Create book via persistence service
        book = Book(
            title=request.title,
            author=request.author,
            isbn=request.isbn,
            notes=request.notes,
            metadata={
                "reading_status": request.reading_status,
                "tags": request.tags,
                "genres": request.genres,
            },
        )
        result = DetectionResult(books=[book])
        created = persist_book(result.books[0], user.user_id)
        return created

    @app.get("/api/metadata/vocabulary", response_model=MetadataVocabularyResponse)
    def get_metadata_vocabulary(
        user: AuthenticatedUser = REQUIRE_USER_DEP,
    ) -> MetadataVocabularyResponse:
        db_path = config.get_db_path()
        with connect(db_path) as conn:
            vocabulary = metadata_service.get_user_metadata_vocabulary(conn, user_id=user.user_id)
        return MetadataVocabularyResponse(
            reading_statuses=MetadataVocabularyEntry(
                defaults=metadata_service.DEFAULT_READING_STATUSES,
                custom=vocabulary["reading_statuses"],
            ),
            genres=MetadataVocabularyEntry(
                defaults=metadata_service.DEFAULT_GENRES,
                custom=vocabulary["genres"],
            ),
        )

    @app.get("/api/conversations")
    def get_conversations(
        user: AuthenticatedUser = REQUIRE_USER_DEP,
    ) -> list[dict[str, str]]:
        conversations_dir = _user_conversations_directory(user.user_id)
        return list_conversations(conversations_dir)

    @app.get("/api/conversations/{conversation_id}")
    def get_conversation(
        conversation_id: str,
        user: AuthenticatedUser = REQUIRE_USER_DEP,
    ) -> dict[str, Any]:
        conversations_dir = _user_conversations_directory(user.user_id)
        ttl_seconds = config.get_conversation_ttl_seconds()
        try:
            state = load_conversation(
                conversations_dir,
                conversation_id,
                ttl_seconds,
                refresh=False,
            )
        except ConversationNotFoundError as err:
            raise HTTPException(status_code=404, detail="Conversation not found") from err
        except ConversationExpiredError as err:
            raise HTTPException(status_code=410, detail="Conversation expired") from err

        return {
            "conversation_id": state.conversation_id,
            "expires_at": state.expires_at,
            "messages": state.messages,
            "tool_logs": state.tool_logs,
        }

    @app.post("/api/assistant", response_model=AssistantResponse)
    async def assistant(
        conversation_id: str | None = Form(default=None),
        message: str | None = Form(default=None),
        images: list[UploadFile] | None = ASSISTANT_IMAGES_DEP,
        user: AuthenticatedUser = REQUIRE_USER_DEP,
    ) -> AssistantResponse:
        conversations_dir = _user_conversations_directory(user.user_id)
        ttl_seconds = config.get_conversation_ttl_seconds()

        uploads = images or []
        safe_message = sanitize_message(message)

        temp_assets: list[dict[str, Any]] = []
        response_state: ConversationState | None = None
        response_books: list[Book] = []
        response_tool_logs: list[dict[str, object]] = []
        draft_id: str | None = None

        try:
            for upload in uploads:
                contents = await upload.read()
                if not contents:
                    continue
                suffix = Path(upload.filename).suffix or ".jpg"
                with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as temp_file:
                    temp_file.write(contents)
                    temp_assets.append(
                        {
                            "path": Path(temp_file.name),
                            "filename": upload.filename,
                            "bytes": contents,
                            "content_type": upload.content_type,
                        }
                    )

            if uploads and not temp_assets:
                raise HTTPException(status_code=400, detail="Image file is empty")

            try:
                state, books, tool_logs = run_assistant_turn(
                    conversations_dir,
                    ttl_seconds,
                    message=safe_message,
                    image_paths=[asset["path"] for asset in temp_assets],
                    conversation_id=conversation_id,
                    user_id=user.user_id,
                )
            except ConversationNotFoundError as err:
                raise HTTPException(status_code=404, detail="Conversation not found") from err
            except ConversationExpiredError as err:
                raise HTTPException(status_code=410, detail="Conversation expired") from err

            response_state = state
            response_books = books
            response_tool_logs = list(state.tool_logs) + tool_logs

            attachments = _store_conversation_assets(
                user_id=user.user_id,
                conversation_id=response_state.conversation_id,
                assets=temp_assets,
            )
            _attach_assets_to_last_user_message(response_state, attachments)
            if attachments:
                persist_conversation(conversations_dir, response_state)

            user_message = state.messages[-1]["content"] if state.messages else ""
            if temp_assets:
                first_asset = temp_assets[0]
                json_payload = (
                    response_tool_logs[0].get("raw_response")
                    if response_tool_logs and response_tool_logs[0].get("raw_response")
                    else "{}"
                )
                draft_dir = _user_drafts_directory(user.user_id)
                draft = create_draft(
                    drafts_dir=str(draft_dir),
                    original_filename=first_asset.get("filename") or "upload.jpg",
                    image_bytes=first_asset["bytes"],
                    model=config.get_assistant_model(),
                    raw_json=json_payload,
                    user_message=user_message,
                    books=list(response_books),
                )
                draft_id = draft.draft_id
        finally:
            for asset in temp_assets:
                asset["path"].unlink(missing_ok=True)

        removed_conversations = cleanup_expired_conversations(conversations_dir)
        if removed_conversations:
            assets_root = _user_conversation_assets_root(user.user_id)
            for conversation in removed_conversations:
                shutil.rmtree(assets_root / conversation, ignore_errors=True)

        assert response_state is not None
        return AssistantResponse(
            conversation_id=response_state.conversation_id,
            expires_at=response_state.expires_at,
            messages=response_state.messages,
            books=response_books,
            tool_logs=response_tool_logs,
            draft_id=draft_id or "",
        )

    @app.post("/api/chat", response_model=DraftResponse)
    async def chat(
        message: str | None = Form(default=None),
        image: UploadFile = CHAT_IMAGE_DEP,
        user: AuthenticatedUser = REQUIRE_USER_DEP,
    ) -> DraftResponse:
        user_message = message or DEFAULT_USER_MESSAGE
        image_bytes = await image.read()
        if not image_bytes:
            raise HTTPException(status_code=400, detail="Image file is empty")

        temp_ext = Path(image.filename).suffix or ".jpg"
        with tempfile.NamedTemporaryFile(suffix=temp_ext, delete=False) as temp_file:
            temp_file.write(image_bytes)
            temp_path = Path(temp_file.name)

        try:
            detection_result, raw_json = detect_books(str(temp_path), user_message=user_message)
        finally:
            temp_path.unlink(missing_ok=True)

        draft_dir = _user_drafts_directory(user.user_id)
        draft = create_draft(
            drafts_dir=str(draft_dir),
            original_filename=image.filename,
            image_bytes=image_bytes,
            model=config.get_assistant_model(),
            raw_json=raw_json,
            user_message=user_message,
            books=list(detection_result.books),
        )
        return DraftResponse(draft_id=draft.draft_id, books=draft.books)

    @app.post("/api/drafts/{draft_id}/persist", response_model=PersistDraftResponse)
    def persist_draft(
        draft_id: str,
        payload: PersistDraftRequest,
        background_tasks: BackgroundTasks,
        user: AuthenticatedUser = REQUIRE_USER_DEP,
    ) -> PersistDraftResponse:
        draft_dir = _user_drafts_directory(user.user_id)
        draft = load_draft(drafts_dir=str(draft_dir), draft_id=draft_id)
        detection = DetectionResult(books=list(payload.books))
        detection_id, isbns = persist_detection_success(
            draft.image_path,
            draft.model,
            draft.raw_json,
            detection,
            user_id=user.user_id,
        )
        covers_dir = config.get_covers_dir()
        for isbn in isbns:
            background_tasks.add_task(fetch_cover, isbn, covers_dir)
        delete_draft(drafts_dir=str(draft_dir), draft_id=draft_id)
        return PersistDraftResponse(detection_id=detection_id)

    @app.delete("/api/drafts/{draft_id}", status_code=204)
    def delete_draft_endpoint(
        draft_id: str,
        user: AuthenticatedUser = REQUIRE_USER_DEP,
    ) -> Response:
        draft_dir = _user_drafts_directory(user.user_id)
        try:
            load_draft(drafts_dir=str(draft_dir), draft_id=draft_id)
        except FileNotFoundError as err:
            raise HTTPException(status_code=404, detail="Draft not found") from err
        delete_draft(drafts_dir=str(draft_dir), draft_id=draft_id)
        clear_verification_record(_verification_key(user.user_id, draft_id))
        return Response(status_code=204)

    @app.post(
        "/api/drafts/{draft_id}/verify",
        response_model=DraftVerificationResponse,
    )
    def start_draft_verification(
        draft_id: str,
        payload: DraftVerificationRequest,
        background_tasks: BackgroundTasks,
        user: AuthenticatedUser = REQUIRE_USER_DEP,
    ) -> DraftVerificationResponse:
        draft_dir = _user_drafts_directory(user.user_id)
        try:
            draft = load_draft(drafts_dir=str(draft_dir), draft_id=draft_id)
        except FileNotFoundError as err:
            raise HTTPException(status_code=404, detail="Draft not found") from err

        storage_key = _verification_key(user.user_id, draft_id)
        mark_verification_pending(storage_key)
        _append_conversation_message(
            user.user_id,
            payload.conversation_id,
            {"role": "assistant", "content": "Verifying details and fetching ISBNs…"},
        )
        background_tasks.add_task(
            _execute_verification,
            storage_key,
            draft.books,
            payload.conversation_id,
        )
        return DraftVerificationResponse(status="pending", summary="Verification queued")

    @app.get(
        "/api/drafts/{draft_id}/verify",
        response_model=DraftVerificationResponse,
    )
    def get_draft_verification(
        draft_id: str,
        user: AuthenticatedUser = REQUIRE_USER_DEP,
    ) -> DraftVerificationResponse:
        storage_key = _verification_key(user.user_id, draft_id)
        record = get_verification_record(storage_key)
        if record is None:
            raise HTTPException(status_code=404, detail="Verification not started")
        return DraftVerificationResponse(
            status=record.status,
            summary=record.summary,
            books=record.books,
        )

    @app.get("/api/auth/me", response_model=AuthStatusResponse)
    def auth_me(request: Request, response: Response) -> AuthStatusResponse:
        if config.get_auth_mode() == "disabled":
            db_path = config.get_db_path()
            with connect(db_path) as conn:
                user_id = users.get_or_create_local_user(conn)
                session_token = auth_service.generate_token()
                expires_at = _future_iso(config.get_session_ttl_seconds())
                users.create_session(conn, user_id=user_id, token=session_token, expires_at=expires_at)
            _set_session_cookie(response, session_token)
            return AuthStatusResponse(status="authenticated", message="Session valid")

        require_user(request, response)
        return AuthStatusResponse(status="authenticated", message="Session valid")

    @app.post("/api/auth/signup", response_model=AuthStatusResponse)
    def signup(payload: SignupRequest, response: Response) -> AuthStatusResponse:
        if len(payload.password) < 8:
            raise HTTPException(status_code=400, detail="Password must be at least 8 characters")

        salt = auth_service.generate_salt()
        password_hash = auth_service.hash_password(payload.password, salt=salt)
        db_path = config.get_db_path()
        try:
            with connect(db_path) as conn:
                user_id = users.create_user(
                    conn,
                    email=payload.email,
                    password_hash=password_hash,
                    password_salt=salt,
                )
        except sqlite3.IntegrityError as exc:
            raise HTTPException(status_code=400, detail="Email already registered") from exc

        if not config.get_auth_verification_required():
            with connect(db_path) as conn:
                users.mark_user_verified(conn, user_id)
                session_token = auth_service.generate_token()
                users.create_session(
                    conn,
                    user_id=user_id,
                    token=session_token,
                    expires_at=_future_iso(config.get_session_ttl_seconds()),
                )
            _set_session_cookie(response, session_token)
            return AuthStatusResponse(status="authenticated", message="Signed up")

        with connect(db_path) as conn:
            verification_token = auth_service.generate_token()
            users.create_email_verification_token(
                conn,
                user_id=user_id,
                token_hash=auth_service.hash_token(verification_token),
                expires_at=_future_iso(config.get_verification_ttl_seconds()),
            )
        verification_url = f"{config.get_frontend_base_url()}/auth/verify?token={verification_token}"
        return AuthStatusResponse(
            status="pending_verification",
            message="Check your email for the verification link.",
            verification_token=verification_token,
            verification_url=verification_url,
        )

    @app.post("/api/auth/login", response_model=AuthStatusResponse)
    def login(payload: LoginRequest, response: Response) -> AuthStatusResponse:
        db_path = config.get_db_path()
        with connect(db_path) as conn:
            user = users.get_user_by_email(conn, payload.email)
            if user is None:
                return _invalid_credentials_response()
            if not auth_service.verify_password(payload.password, user["password_hash"], salt=user["password_salt"]):
                return _invalid_credentials_response()
            if not user["is_verified"]:
                if config.get_auth_verification_required():
                    return AuthStatusResponse(
                        status="check_email",
                        message="Verify your email before logging in.",
                    )
                users.mark_user_verified(conn, user["id"])

            token = auth_service.generate_token()
            expires_at = _future_iso(config.get_session_ttl_seconds())
            try:
                users.create_session(conn, user_id=user["id"], token=token, expires_at=expires_at)
            except users.SessionLimitError as exc:
                revoke_token = _store_revoke_token(user["id"])
                return AuthStatusResponse(
                    status="max_sessions",
                    message=str(exc),
                    revoke_token=revoke_token,
                )

        _set_session_cookie(response, token)
        return AuthStatusResponse(status="authenticated", message="Logged in")

    @app.post("/api/auth/logout", response_model=AuthStatusResponse)
    def logout(response: Response, user: AuthenticatedUser = REQUIRE_USER_DEP) -> AuthStatusResponse:
        db_path = config.get_db_path()
        with connect(db_path) as conn:
            users.delete_session(conn, user.token)
        response.delete_cookie(SESSION_COOKIE_NAME, path="/")
        return AuthStatusResponse(status="verified", message="Logged out")

    @app.post("/api/auth/verify", response_model=AuthStatusResponse)
    def verify(payload: VerifyRequest, response: Response) -> AuthStatusResponse:
        token_hash = auth_service.hash_token(payload.token)
        db_path = config.get_db_path()
        with connect(db_path) as conn:
            record = users.get_email_verification_token(conn, token_hash)
            if record is None or _token_expired(record.expires_at):
                raise HTTPException(status_code=400, detail="Invalid or expired token")
            users.mark_user_verified(conn, record.user_id)
            users.delete_email_verification_token(conn, token_hash)
            session_token = auth_service.generate_token()
            users.create_session(
                conn,
                user_id=record.user_id,
                token=session_token,
                expires_at=_future_iso(config.get_session_ttl_seconds()),
            )

        _set_session_cookie(response, session_token)
        return AuthStatusResponse(status="authenticated", message="Email verified and signed in")

    @app.post("/api/auth/sessions/revoke-oldest", response_model=AuthStatusResponse)
    def revoke_oldest(payload: RevokeSessionRequest) -> AuthStatusResponse:
        user_id = _consume_revoke_token(payload.revoke_token)
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid or expired revoke token")

        db_path = config.get_db_path()
        with connect(db_path) as conn:
            if not users.revoke_oldest_session(conn, user_id):
                raise HTTPException(status_code=404, detail="No session to revoke")

        return AuthStatusResponse(status="verified", message="Oldest session revoked")

    @app.post("/api/auth/password-reset", response_model=AuthStatusResponse)
    def request_password_reset(payload: PasswordResetRequest) -> AuthStatusResponse:
        db_path = config.get_db_path()
        with connect(db_path) as conn:
            user = users.get_user_by_email(conn, payload.email)
            if user is None:
                return AuthStatusResponse(
                    status="check_email",
                    message="If the account exists, check your email for instructions.",
                )
            if users.get_active_password_reset_token(conn, user["id"]) is not None:
                return AuthStatusResponse(
                    status="check_email",
                    message="Check your email for the existing reset link.",
                )
            reset_token = auth_service.generate_token()
            users.create_password_reset_token(
                conn,
                user_id=user["id"],
                token_hash=auth_service.hash_token(reset_token),
                expires_at=_future_iso(config.get_reset_ttl_seconds()),
            )

        reset_url = f"{config.get_frontend_base_url()}/auth/reset/confirm?token={reset_token}"
        return AuthStatusResponse(
            status="check_email",
            message="If the account exists, check your email for the reset link.",
            reset_token=reset_token,
            reset_url=reset_url,
        )

    @app.post("/api/auth/password-reset/confirm", response_model=AuthStatusResponse)
    def confirm_password_reset(payload: PasswordResetConfirmRequest, response: Response) -> AuthStatusResponse:
        token_hash = auth_service.hash_token(payload.token)
        db_path = config.get_db_path()
        with connect(db_path) as conn:
            record = users.get_password_reset_token(conn, token_hash)
            if record is None or _token_expired(record.expires_at):
                raise HTTPException(status_code=400, detail="Invalid or expired token")
            if payload.password != payload.confirm_password:
                raise HTTPException(status_code=400, detail="Passwords must match")
            if len(payload.password) < 8:
                raise HTTPException(status_code=400, detail="Password must be at least 8 characters")
            salt = auth_service.generate_salt()
            password_hash = auth_service.hash_password(payload.password, salt=salt)
            users.update_user_password(conn, record.user_id, password_hash, salt)
            users.delete_password_reset_token(conn, token_hash)
            session_token = auth_service.generate_token()
            users.create_session(
                conn,
                user_id=record.user_id,
                token=session_token,
                expires_at=_future_iso(config.get_session_ttl_seconds()),
            )

        _set_session_cookie(response, session_token)
        return AuthStatusResponse(status="authenticated", message="Password updated")

    @app.post("/api/auth/password-change", response_model=AuthStatusResponse)
    def change_password(
        payload: PasswordChangeRequest,
        response: Response,
        user: AuthenticatedUser = REQUIRE_USER_DEP,
    ) -> AuthStatusResponse:
        if payload.new_password != payload.confirm_password:
            raise HTTPException(status_code=400, detail="Passwords must match")
        if len(payload.new_password) < 8:
            raise HTTPException(status_code=400, detail="Password must be at least 8 characters")

        db_path = config.get_db_path()
        with connect(db_path) as conn:
            stored = users.get_user_by_id(conn, user.user_id)
            if stored is None:
                raise HTTPException(status_code=404, detail="User not found")
            if not auth_service.verify_password(
                payload.current_password,
                stored["password_hash"],
                salt=stored["password_salt"],
            ):
                return _invalid_credentials_response()
            salt = auth_service.generate_salt()
            password_hash = auth_service.hash_password(payload.new_password, salt=salt)
            users.update_user_password(conn, user.user_id, password_hash, salt)

        _set_session_cookie(response, user.token)
        return AuthStatusResponse(status="authenticated", message="Password changed")

    app.mount("/assistant-images", _create_conversation_assets_subapp())
    app.mount("/covers", _create_covers_subapp())
    return app


app = create_app()
