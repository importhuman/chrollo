"""Library CRUD helper handling metadata stored as JSON inside the metadata column."""

from __future__ import annotations

import sqlite3

from backend.app import config, database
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


def list_books(status: str | None = None, tag: str | None = None, *, user_id: int) -> list[Book]:
    db_path = config.get_db_path()
    with connect(db_path) as conn:
        rows = database.list_books(conn, user_id=user_id)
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
        row = database.get_book_row(conn, book_id, user_id=user_id)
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
    metadata_json = metadata_service.metadata_json(
        metadata_service.sanitize_metadata(
            {
                "reading_status": reading_status,
                "tags": tags,
                "genres": genres,
            }
        )
    )
    db_path = config.get_db_path()
    with connect(db_path) as conn:
        updated_row = database.update_book_row(
            conn,
            book_id,
            title=title,
            author=author,
            isbn=isbn,
            notes=notes,
            metadata_json=metadata_json,
            user_id=user_id,
        )
        if not updated_row:
            return None
        return _row_to_book(updated_row)


def delete_book(book_id: int, *, user_id: int) -> int:
    db_path = config.get_db_path()
    with connect(db_path) as conn:
        return database.soft_delete_book(conn, book_id, user_id=user_id)
