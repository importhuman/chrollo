from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from uuid import uuid4

from backend.app.schemas import Book


@dataclass(frozen=True)
class Draft:
    draft_id: str
    image_path: str
    model: str
    raw_json: str
    user_message: str
    books: list[Book]


def _ensure_drafts_dir(drafts_dir: str) -> Path:
    path = Path(drafts_dir)
    path.mkdir(parents=True, exist_ok=True)
    return path


def create_draft(
    *,
    drafts_dir: str,
    original_filename: str,
    image_bytes: bytes,
    model: str,
    raw_json: str,
    user_message: str,
    books: list[Book],
) -> Draft:
    drafts_path = _ensure_drafts_dir(drafts_dir)
    draft_id = uuid4().hex
    extension = Path(original_filename).suffix or ".jpg"
    image_path = drafts_path / f"{draft_id}{extension}"
    metadata_path = drafts_path / f"{draft_id}.json"

    image_path.write_bytes(image_bytes)

    metadata = {
        "draft_id": draft_id,
        "image_path": str(image_path),
        "model": model,
        "raw_json": raw_json,
        "user_message": user_message,
        "books": [book.model_dump() for book in books],
    }

    metadata_path.write_text(json.dumps(metadata, ensure_ascii=False))

    return Draft(
        draft_id=draft_id,
        image_path=str(image_path),
        model=model,
        raw_json=raw_json,
        user_message=user_message,
        books=books,
    )


def load_draft(*, drafts_dir: str, draft_id: str) -> Draft:
    drafts_path = _ensure_drafts_dir(drafts_dir)
    metadata_path = drafts_path / f"{draft_id}.json"
    payload = json.loads(metadata_path.read_text(encoding="utf-8"))
    books = [Book(**b) for b in payload["books"]]

    return Draft(
        draft_id=payload["draft_id"],
        image_path=payload["image_path"],
        model=payload["model"],
        raw_json=payload["raw_json"],
        user_message=payload["user_message"],
        books=books,
    )


def delete_draft(*, drafts_dir: str, draft_id: str) -> None:
    drafts_path = _ensure_drafts_dir(drafts_dir)
    metadata_path = drafts_path / f"{draft_id}.json"
    metadata_path.unlink(missing_ok=True)
    for entry in drafts_path.glob(f"{draft_id}.*"):
        if entry.name.endswith(".json"):
            continue
        entry.unlink(missing_ok=True)
