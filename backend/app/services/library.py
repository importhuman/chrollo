"""Library CRUD helper handling metadata stored as JSON inside the metadata column."""

from __future__ import annotations

import sqlite3

from backend.app import config
from backend.app.database import connect
from backend.app.schemas import Book
from backend.app.services import metadata as metadata_service


def _parse_metadata(value: str | None) -> dict[str, object]:
    return metadata_service.parse_metadata(value)


def _row_to_book(row: sqlite3.Row) -> Book:
    payload = dict(row)
    metadata = _parse_metadata(payload.get("metadata"))
    payload["notes"] = payload.get("notes")
    payload["metadata"] = metadata
    return Book(**payload)


def _metadata_json(
    reading_status: str | None,
    tags: list[str] | None,
    genres: list[str] | None,
) -> str:
    payload = metadata_service.sanitize_metadata(
        {
            "reading_status": reading_status,
            "tags": tags,
            "genres": genres,
        }
    )
    return metadata_service.metadata_json(payload)


def list_books(status: str | None = None, tag: str | None = None, *, user_id: int) -> list[Book]:
    db_path = config.get_db_path()
    with connect(db_path) as conn:
        previous_row_factory = conn.row_factory
        try:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                (
                    "SELECT id, title, author, isbn, notes, metadata FROM books "
                    "WHERE user_id = ? AND deleted_at IS NULL ORDER BY id DESC"
                ),
                (user_id,),
            ).fetchall()
        finally:
            conn.row_factory = previous_row_factory
        books: list[Book] = []
        for row in rows:
            book = _row_to_book(row)
            if status and book.metadata.reading_status != status:
                continue
            if tag and tag not in book.metadata.tags:
                continue
            books.append(book)
        return books


def get_book(book_id: int, user_id: int) -> Book | None:
    db_path = config.get_db_path()
    with connect(db_path) as conn:
        conn.row_factory = sqlite3.Row
        row = conn.execute(
            (
                "SELECT id, title, author, isbn, notes, metadata FROM books "
                "WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
            ),
            (book_id, user_id),
        ).fetchone()
        if not row:
            return None
        return _row_to_book(row)


def update_book(
    book_id: int,
    *,
    title: str,
    author: str | None,
    isbn: str | None,
    notes: str | None,
    reading_status: str | None,
    tags: list[str] | None,
    genres: list[str] | None,
    user_id: int,
) -> Book | None:
    metadata_json = _metadata_json(reading_status, tags, genres)
    db_path = config.get_db_path()
    with connect(db_path) as conn:
        cursor = conn.execute(
            (
                "UPDATE books SET title = ?, author = ?, isbn = ?, notes = ?, metadata = ? "
                "WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
            ),
            (title, author, isbn, notes, metadata_json, book_id, user_id),
        )
        if cursor.rowcount == 0:
            return None

        conn.row_factory = sqlite3.Row
        updated_row = conn.execute(
            (
                "SELECT id, title, author, isbn, notes, metadata FROM books "
                "WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
            ),
            (book_id, user_id),
        ).fetchone()
        if not updated_row:
            return None
        return _row_to_book(updated_row)


def delete_book(book_id: int, *, user_id: int) -> int:
    db_path = config.get_db_path()
    with connect(db_path) as conn:
        cursor = conn.execute(
            (
                "UPDATE books SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') "
                "WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
            ),
            (book_id, user_id),
        )
        return cursor.rowcount
