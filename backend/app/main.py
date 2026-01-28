from __future__ import annotations

import tempfile
from pathlib import Path
from typing import Iterable

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from backend.app import config
from backend.app.database import (
    connect,
    list_books,
    insert_books,
    insert_detection,
    insert_image,
    sqlite3,
)
from backend.app.schemas import (
    DraftResponse,
    DetectionResult,
    PersistDraftRequest,
    PersistDraftResponse,
)
from backend.app.services.detection import detect_books
from backend.app.services.drafts import create_draft, delete_draft, load_draft
from backend.app.services.persistence import persist_detection_success


ALLOWED_ORIGINS = ["http://localhost:5173"]
DRAFTS_DIR = Path("data/drafts")
DEFAULT_USER_MESSAGE = "Please identify the books in this image."


def _ensure_draft_directory() -> Path:
    DRAFTS_DIR.mkdir(parents=True, exist_ok=True)
    return DRAFTS_DIR


def create_app() -> FastAPI:
    app = FastAPI()
    app.add_middleware(
        CORSMiddleware,
        allow_origins=ALLOWED_ORIGINS,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/api/books")
    def get_books() -> list[dict]:
        db_path = config.get_db_path()
        with connect(db_path) as conn:
            rows = list_books(conn)
        return [dict(row) for row in rows]

    @app.post("/api/chat", response_model=DraftResponse)
    async def chat(
        message: str | None = Form(default=None),
        image: UploadFile = File(...),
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
