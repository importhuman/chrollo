"""Library CRUD helper handling metadata stored as JSON inside the metadata column."""

from __future__ import annotations

import json
import sqlite3
from typing import Iterable

from backend.app import config
from backend.app.database import connect
from backend.app.database import list_books as db_list_books
from backend.app.schemas import Book


def _parse_metadata(value: str | None) -> dict[str, object | None]:
    if not value:
        return {"status": None, "tags": []}
    try:
        decoded = json.loads(value)
    except json.JSONDecodeError:
        return {"status": None, "tags": []}

    tags = decoded.get("tags")
    return {
        "status": decoded.get("status"),
        "tags": list(tags) if isinstance(tags, Iterable) else [],
    }


def _row_to_book(row: sqlite3.Row) -> Book:
    payload = dict(row)
    metadata = _parse_metadata(payload.get("metadata"))
    payload["notes"] = payload.get("notes")
    payload["metadata"] = metadata
    return Book(**payload)


def _metadata_json(status: str | None, tags: list[str] | None) -> str:
    payload = {
        "status": status,
        "tags": tags or [],
    }
    return json.dumps(payload)


def list_books(status: str | None = None, tag: str | None = None) -> list[Book]:
    db_path = config.get_db_path()
    with connect(db_path) as conn:
        rows = db_list_books(conn)
        books: list[Book] = []
        for row in rows:
            book = _row_to_book(row)
            metadata = book.metadata
            if status and metadata.get("status") != status:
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
    status: str | None = None,
    notes: str | None = None,
    tags: list[str] | None = None,
) -> int:
    db_path = config.get_db_path()
    with connect(db_path) as conn:
        cursor = conn.execute("SELECT metadata FROM books WHERE id = ?", (book_id,))
        row = cursor.fetchone()
        if not row:
            return 0

        metadata = _parse_metadata(row[0])
        if status is not None:
            metadata["status"] = status
        if tags is not None:
            metadata["tags"] = tags

        updates = ["metadata = ?"]
        params: list[object | None] = [
            _metadata_json(metadata["status"], metadata["tags"])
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
