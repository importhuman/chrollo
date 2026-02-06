from __future__ import annotations

import tempfile
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from backend.app import config
from backend.app.middleware.security import SecurityMiddleware
from backend.app.schemas import (
    AssistantResponse,
    Book,
    DetectionResult,
    DraftResponse,
    PersistDraftRequest,
    PersistDraftResponse,
)
from backend.app.services.assistant import run_assistant_turn, sanitize_message
from backend.app.services.conversations import (
    ConversationExpiredError,
    ConversationNotFoundError,
    ConversationState,
    cleanup_expired_conversations,
    list_conversations,
    load_conversation,
)
from backend.app.services.detection import detect_books
from backend.app.services.drafts import create_draft, delete_draft, load_draft
from backend.app.services.library import list_books as list_library_books
from backend.app.services.persistence import persist_detection_success

ALLOWED_ORIGINS = ["http://localhost:5173"]
DRAFTS_DIR = Path("data/drafts")
DEFAULT_USER_MESSAGE = "Please identify the books in this image."
CHAT_IMAGE_DEP = File(...)
ASSISTANT_IMAGES_DEP = File(default=None)


def _ensure_draft_directory() -> Path:
    DRAFTS_DIR.mkdir(parents=True, exist_ok=True)
    return DRAFTS_DIR


def _ensure_conversations_directory() -> Path:
    path = Path(config.get_conversations_dir())
    path.mkdir(parents=True, exist_ok=True)
    return path


def create_app() -> FastAPI:
    app = FastAPI()
    app.add_middleware(
        CORSMiddleware,
        allow_origins=ALLOWED_ORIGINS,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.add_middleware(SecurityMiddleware, allowed_tools=config.get_allowed_tools())

    @app.get("/api/books")
    def get_books(status: str | None = None, tag: str | None = None) -> list[Book]:
        return list_library_books(status=status, tag=tag)

    @app.get("/api/conversations")
    def get_conversations() -> list[dict[str, str]]:
        conversations_dir = _ensure_conversations_directory()
        return list_conversations(conversations_dir)

    @app.get("/api/conversations/{conversation_id}")
    def get_conversation(conversation_id: str) -> dict[str, Any]:
        conversations_dir = _ensure_conversations_directory()
        ttl_seconds = config.get_conversation_ttl_seconds()
        try:
            state = load_conversation(
                conversations_dir,
                conversation_id,
                ttl_seconds,
                refresh=False,
            )
        except ConversationNotFoundError as err:
            raise HTTPException(
                status_code=404, detail="Conversation not found"
            ) from err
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
    ) -> AssistantResponse:
        conversations_dir = _ensure_conversations_directory()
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
                with tempfile.NamedTemporaryFile(
                    suffix=suffix, delete=False
                ) as temp_file:
                    temp_file.write(contents)
                    temp_assets.append(
                        {
                            "path": Path(temp_file.name),
                            "filename": upload.filename,
                            "bytes": contents,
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
                )
            except ConversationNotFoundError as err:
                raise HTTPException(
                    status_code=404, detail="Conversation not found"
                ) from err
            except ConversationExpiredError as err:
                raise HTTPException(
                    status_code=410, detail="Conversation expired"
                ) from err

            response_state = state
            response_books = books
            response_tool_logs = tool_logs

            user_message = state.messages[-1]["content"] if state.messages else ""
            if temp_assets:
                first_asset = temp_assets[0]
                json_payload = (
                    response_tool_logs[0].get("raw_response")
                    if response_tool_logs and response_tool_logs[0].get("raw_response")
                    else "{}"
                )
                draft_dir = _ensure_draft_directory()
                draft = create_draft(
                    drafts_dir=str(draft_dir),
                    original_filename=first_asset.get("filename") or "upload.jpg",
                    image_bytes=first_asset["bytes"],
                    model="gemini/gemini-3-flash-preview",
                    raw_json=json_payload,
                    user_message=user_message,
                    books=list(response_books),
                )
                draft_id = draft.draft_id
        finally:
            for asset in temp_assets:
                asset["path"].unlink(missing_ok=True)

        cleanup_expired_conversations(conversations_dir)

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
            detection_result, raw_json = detect_books(
                str(temp_path), user_message=user_message
            )
        finally:
            temp_path.unlink(missing_ok=True)

        draft_dir = _ensure_draft_directory()
        draft = create_draft(
            drafts_dir=str(draft_dir),
            original_filename=image.filename,
            image_bytes=image_bytes,
            model="gemini/gemini-3-flash-preview",
            raw_json=raw_json,
            user_message=user_message,
            books=list(detection_result.books),
        )
        return DraftResponse(draft_id=draft.draft_id, books=draft.books)

    @app.post("/api/drafts/{draft_id}/persist", response_model=PersistDraftResponse)
    def persist_draft(
        draft_id: str, payload: PersistDraftRequest
    ) -> PersistDraftResponse:
        draft_dir = _ensure_draft_directory()
        draft = load_draft(drafts_dir=str(draft_dir), draft_id=draft_id)
        detection = DetectionResult(books=list(payload.books))
        detection_id = persist_detection_success(
            draft.image_path, draft.model, draft.raw_json, detection
        )
        delete_draft(drafts_dir=str(draft_dir), draft_id=draft_id)
        return PersistDraftResponse(detection_id=detection_id)

    return app


app = create_app()
