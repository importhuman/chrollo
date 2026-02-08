"""Library CRUD helper handling metadata stored as JSON inside the metadata column."""

from __future__ import annotations

import sqlite3
from typing import Iterable

from backend.app import config
from backend.app.database import connect
from backend.app.database import list_books as db_list_books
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


def list_books(
    status: str | None = None, tag: str | None = None, *, user_id: int
) -> list[Book]:
    db_path = config.get_db_path()
    with connect(db_path) as conn:
        rows = db_list_books(conn, user_id=user_id)
        books: list[Book] = []
        for row in rows:
            book = _row_to_book(row)
            metadata = book.metadata
            if status and metadata.get("reading_status") != status:
                continue
            tags = metadata.get("tags")
            normalized_tags = list(tags) if isinstance(tags, Iterable) else []
            if tag and tag not in normalized_tags:
                continue
            books.append(book)
        return books


def update_book_metadata(
    book_id: int,
    *,
    isbn: str | None = None,
    reading_status: str | None = None,
    notes: str | None = None,
    tags: list[str] | None = None,
    genres: list[str] | None = None,
) -> int:
    db_path = config.get_db_path()
    with connect(db_path) as conn:
        cursor = conn.execute("SELECT metadata FROM books WHERE id = ?", (book_id,))
        row = cursor.fetchone()
        if not row:
            return 0

        metadata = _parse_metadata(row[0])
        if reading_status is not None:
            metadata["reading_status"] = reading_status
        if tags is not None:
            metadata["tags"] = tags
        if genres is not None:
            metadata["genres"] = genres

        updates = ["metadata = ?"]
        params: list[object | None] = [
            _metadata_json(
                metadata.get("reading_status"),
                metadata.get("tags"),
                metadata.get("genres"),
            )
        ]
        if notes is not None:
            updates.append("notes = ?")
            params.append(notes)
        if isbn is not None:
            updates.append("isbn = ?")
            params.append(isbn)
        params.append(book_id)

        cursor = conn.execute(
            f"UPDATE books SET {', '.join(updates)} WHERE id = ?", params
        )
        return cursor.rowcount


def delete_book(book_id: int) -> int:
    db_path = config.get_db_path()
    with connect(db_path) as conn:
        cursor = conn.execute("DELETE FROM books WHERE id = ?", (book_id,))
        return cursor.rowcount
