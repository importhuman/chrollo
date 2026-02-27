from __future__ import annotations

import sqlite3
from contextlib import closing, contextmanager
from pathlib import Path
from typing import Iterable, Iterator

from backend.app.schemas import Book, BookMetadata
from backend.app.services import metadata as metadata_service

REQUIRED_TABLES = frozenset(
    {
        "users",
        "sessions",
        "email_verification_tokens",
        "password_reset_tokens",
        "images",
        "detections",
        "books",
    }
)


def _open_connection(db_path: str) -> sqlite3.Connection:
    connection = sqlite3.connect(db_path, check_same_thread=False)
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def is_db_initialized(db_path: str) -> bool:
    path = Path(db_path)
    if not path.exists():
        return False

    uri = f"file:{path}?mode=ro"
    try:
        conn = sqlite3.connect(uri, uri=True)
    except sqlite3.Error:
        return False

    with closing(conn):
        cursor = conn.execute("SELECT name FROM sqlite_master WHERE type='table'")
        tables = {row[0] for row in cursor.fetchall()}
    return REQUIRED_TABLES.issubset(tables)


@contextmanager
def connect(db_path: str) -> Iterator[sqlite3.Connection]:
    connection = _open_connection(db_path)
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def db_has_required_tables(conn: sqlite3.Connection) -> bool:
    cursor = conn.execute("SELECT name FROM sqlite_master WHERE type='table'")
    tables = {row[0] for row in cursor.fetchall()}
    return REQUIRED_TABLES.issubset(tables)


def insert_image(conn: sqlite3.Connection, stored_path: str, user_id: int) -> int:
    cursor = conn.execute(
        "INSERT INTO images (stored_path, user_id) VALUES (?, ?)",
        (stored_path, user_id),
    )
    return cursor.lastrowid


def insert_detection(
    conn: sqlite3.Connection,
    image_id: int,
    model: str,
    raw_json: str,
    user_id: int,
) -> int:
    cursor = conn.execute(
        ("INSERT INTO detections (image_id, model, raw_json, user_id) VALUES (?, ?, ?, ?)"),
        (image_id, model, raw_json, user_id),
    )
    return cursor.lastrowid


def insert_books(
    conn: sqlite3.Connection,
    detection_id: int,
    books: Iterable[Book],
    user_id: int,
) -> None:
    def _metadata_json(book: Book) -> str:
        metadata_value = book.metadata
        if isinstance(metadata_value, dict):
            payload = {
                "reading_status": metadata_value.get("reading_status"),
                "tags": metadata_value.get("tags"),
                "genres": metadata_value.get("genres"),
            }
        elif isinstance(metadata_value, BookMetadata):
            payload = {
                "reading_status": metadata_value.reading_status,
                "tags": metadata_value.tags,
                "genres": metadata_value.genres,
            }
        else:
            payload = {"reading_status": None, "tags": [], "genres": []}
        return metadata_service.metadata_json(metadata_service.sanitize_metadata(payload))

    conn.executemany(
        (
            "INSERT INTO books (detection_id, title, author, isbn, notes, "
            "metadata, user_id) VALUES (?, ?, ?, ?, ?, ?, ?)"
        ),
        [
            (
                detection_id,
                book.title,
                book.author,
                book.isbn,
                book.notes,
                _metadata_json(book),
                user_id,
            )
            for book in books
        ],
    )


def list_books(conn: sqlite3.Connection, user_id: int) -> list[sqlite3.Row]:
    previous_row_factory = conn.row_factory
    try:
        conn.row_factory = sqlite3.Row
        query = (
            "SELECT id, title, author, isbn, notes, metadata FROM books "
            "WHERE deleted_at IS NULL AND user_id = ? ORDER BY id DESC"
        )
        cursor = conn.execute(query, (user_id,))
        return cursor.fetchall()
    finally:
        conn.row_factory = previous_row_factory


def list_books_by_detection(
    conn: sqlite3.Connection,
    detection_id: int,
    *,
    user_id: int,
) -> list[sqlite3.Row]:
    previous_row_factory = conn.row_factory
    try:
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            (
                "SELECT id, title, author, isbn, notes, metadata FROM books "
                "WHERE detection_id = ? AND user_id = ? AND deleted_at IS NULL ORDER BY id"
            ),
            (detection_id, user_id),
        ).fetchall()
        return rows
    finally:
        conn.row_factory = previous_row_factory


def get_book_row(
    conn: sqlite3.Connection,
    book_id: int,
    *,
    user_id: int,
) -> sqlite3.Row | None:
    previous_row_factory = conn.row_factory
    try:
        conn.row_factory = sqlite3.Row
        row = conn.execute(
            (
                "SELECT id, title, author, isbn, notes, metadata FROM books "
                "WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
            ),
            (book_id, user_id),
        ).fetchone()
        return row
    finally:
        conn.row_factory = previous_row_factory


def update_book_row(
    conn: sqlite3.Connection,
    book_id: int,
    *,
    title: str,
    author: str | None,
    isbn: str | None,
    notes: str | None,
    metadata_json: str,
    user_id: int,
) -> sqlite3.Row | None:
    cursor = conn.execute(
        (
            "UPDATE books SET title = ?, author = ?, isbn = ?, notes = ?, metadata = ? "
            "WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
        ),
        (title, author, isbn, notes, metadata_json, book_id, user_id),
    )
    if cursor.rowcount == 0:
        return None
    return get_book_row(conn, book_id, user_id=user_id)


def soft_delete_book(conn: sqlite3.Connection, book_id: int, *, user_id: int) -> int:
    cursor = conn.execute(
        (
            "UPDATE books SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') "
            "WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
        ),
        (book_id, user_id),
    )
    return cursor.rowcount


def list_books_by_ids(
    conn: sqlite3.Connection,
    ids: list[int],
    *,
    user_id: int,
) -> list[sqlite3.Row]:
    if not ids:
        return []
    placeholders = ", ".join(["?"] * len(ids))
    previous_row_factory = conn.row_factory
    try:
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            (
                "SELECT id, title, author, isbn, notes, metadata "
                f"FROM books WHERE id IN ({placeholders}) AND user_id = ? AND deleted_at IS NULL"
            ),
            (*ids, user_id),
        ).fetchall()
        return rows
    finally:
        conn.row_factory = previous_row_factory


def soft_delete_books_by_ids(
    conn: sqlite3.Connection,
    ids: list[int],
    *,
    user_id: int,
) -> int:
    if not ids:
        return 0
    placeholders = ", ".join(["?"] * len(ids))
    cursor = conn.execute(
        (
            "UPDATE books SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') "
            f"WHERE id IN ({placeholders}) AND user_id = ? AND deleted_at IS NULL"
        ),
        (*ids, user_id),
    )
    return cursor.rowcount


def list_book_metadata_by_user(conn: sqlite3.Connection, *, user_id: int) -> list[str | None]:
    cursor = conn.execute("SELECT metadata FROM books WHERE user_id = ?", (user_id,))
    return [row[0] for row in cursor.fetchall()]


def update_session_expiry(conn: sqlite3.Connection, token: str, expires_at: str) -> int:
    cursor = conn.execute(
        "UPDATE sessions SET expires_at = ? WHERE session_token = ?",
        (expires_at, token),
    )
    return cursor.rowcount
