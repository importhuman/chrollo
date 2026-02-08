from __future__ import annotations

from backend.app import config
from backend.app.database import (
    connect,
    insert_books,
    insert_detection,
    insert_image,
)
from backend.app.schemas import Book, DetectionResult
from backend.app.services.storage import copy_image_to_uploads


def persist_detection_success(
    original_image_path: str,
    model: str,
    raw_json: str,
    result: DetectionResult,
    *,
    user_id: int = 1,
) -> int:
    db_path = config.get_db_path()
    stored_path = copy_image_to_uploads(original_image_path, config.get_uploads_dir())

    with connect(db_path) as conn:
        image_id = insert_image(conn, stored_path, user_id=user_id)
        detection_id = insert_detection(
            conn, image_id, model, raw_json, user_id=user_id
        )
        filtered_books = _filter_empty_books(result.books)
        insert_books(conn, detection_id, filtered_books, user_id=user_id)

    return detection_id


def _filter_empty_books(books: list[Book]) -> list[Book]:
    return [book for book in books if book.title.strip() or book.author.strip()]
