from __future__ import annotations

import sqlite3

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
) -> tuple[int, list[str]]:
    db_path = config.get_db_path()
    stored_path = copy_image_to_uploads(original_image_path, config.get_uploads_dir())

    with connect(db_path) as conn:
        image_id = insert_image(conn, stored_path, user_id=user_id)
        detection_id = insert_detection(conn, image_id, model, raw_json, user_id=user_id)
        filtered_books = _filter_empty_books(result.books)
        insert_books(conn, detection_id, filtered_books, user_id=user_id)
        isbns = _collect_isbns(filtered_books)

    return detection_id, isbns


def _filter_empty_books(books: list[Book]) -> list[Book]:
    return [book for book in books if book.title.strip() or (book.author or "").strip()]


def _collect_isbns(books: list[Book]) -> list[str]:
    return [isbn for book in books if (isbn := (book.isbn or "").strip())]


def persist_book(book: Book, user_id: int) -> Book:
    db_path = config.get_db_path()
    with connect(db_path) as conn:
        detection_id = _create_manual_detection(conn, user_id=user_id)
        insert_books(conn, detection_id, [book], user_id=user_id)
        conn.row_factory = sqlite3.Row
        row = conn.execute(
            (
                "SELECT id, title, author, isbn, notes, metadata FROM books "
                "WHERE detection_id = ? AND user_id = ? AND deleted_at IS NULL"
            ),
            (detection_id, user_id),
        ).fetchone()
        if not row:
            raise ValueError("Failed to create book")
        return Book(
            id=row["id"],
            title=row["title"],
            author=row["author"],
            isbn=row["isbn"],
            notes=row["notes"],
            metadata=book.metadata,
        )


def _create_manual_detection(conn: sqlite3.Connection, *, user_id: int) -> int:
    image_id = insert_image(conn, "assistant://manual", user_id=user_id)
    return insert_detection(conn, image_id, "assistant", "{}", user_id=user_id)
