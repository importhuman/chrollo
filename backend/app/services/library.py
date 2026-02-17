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
    author: str | None = None,
    isbn: str | None = None,
    notes: str | None = None,
    reading_status: str | None = None,
    tags: list[str] | None = None,
    genres: list[str] | None = None,
) -> Book | None:
    db_path = config.get_db_path()
    with connect(db_path) as conn:
        cursor = conn.execute(
            "SELECT metadata FROM books WHERE id = ? AND deleted_at IS NULL",
            (book_id,),
        )
        row = cursor.fetchone()
        if not row:
            return None

        metadata = _parse_metadata(row[0])
        if reading_status is not None:
            metadata["reading_status"] = reading_status
        if tags is not None:
            metadata["tags"] = tags
        if genres is not None:
            metadata["genres"] = genres

        conn.execute(
            (
                "UPDATE books SET title = ?, author = ?, isbn = ?, notes = ?, "
                "metadata = ? WHERE id = ? AND deleted_at IS NULL"
            ),
            (
                title,
                author,
                isbn,
                notes,
                _metadata_json(
                    metadata.get("reading_status"),
                    metadata.get("tags"),
                    metadata.get("genres"),
                ),
                book_id,
            ),
        )

        conn.row_factory = sqlite3.Row
        updated_row = conn.execute(
            ("SELECT id, title, author, isbn, notes, metadata FROM books WHERE id = ? AND deleted_at IS NULL"),
            (book_id,),
        ).fetchone()
        if not updated_row:
            return None
        return _row_to_book(updated_row)


def delete_book(book_id: int) -> int:
    db_path = config.get_db_path()
    with connect(db_path) as conn:
        cursor = conn.execute(
            ("UPDATE books SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND deleted_at IS NULL"),
            (book_id,),
        )
        return cursor.rowcount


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
        cursor = conn.execute(
            "SELECT metadata FROM books WHERE id = ? AND deleted_at IS NULL",
            (book_id,),
        )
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
            f"UPDATE books SET {', '.join(updates)} WHERE id = ? AND deleted_at IS NULL",
            params,
        )
        return cursor.rowcount
