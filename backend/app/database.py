from __future__ import annotations

import sqlite3
from contextlib import closing, contextmanager
from pathlib import Path
from threading import Lock
from typing import Iterable, Iterator

from backend.app.schemas import Book

REQUIRED_TABLES = frozenset({"images", "detections", "books"})
_connection_cache: dict[str, sqlite3.Connection] = {}
_cache_lock = Lock()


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


def _get_connection(db_path: str) -> sqlite3.Connection:
    with _cache_lock:
        connection = _connection_cache.get(db_path)
        if connection is not None:
            return connection
        connection = sqlite3.connect(db_path)
        connection.execute("PRAGMA foreign_keys = ON")
        _connection_cache[db_path] = connection
        return connection


@contextmanager
def connect(db_path: str) -> Iterator[sqlite3.Connection]:
    connection = _get_connection(db_path)
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise


def db_has_required_tables(conn: sqlite3.Connection) -> bool:
    cursor = conn.execute("SELECT name FROM sqlite_master WHERE type='table'")
    tables = {row[0] for row in cursor.fetchall()}
    return REQUIRED_TABLES.issubset(tables)


def insert_image(conn: sqlite3.Connection, stored_path: str) -> int:
    cursor = conn.execute("INSERT INTO images (stored_path) VALUES (?)", (stored_path,))
    return cursor.lastrowid


def insert_detection(
    conn: sqlite3.Connection,
    image_id: int,
    model: str,
    raw_json: str,
) -> int:
    cursor = conn.execute(
        "INSERT INTO detections (image_id, model, raw_json) VALUES (?, ?, ?)",
        (image_id, model, raw_json),
    )
    return cursor.lastrowid


def insert_books(
    conn: sqlite3.Connection,
    detection_id: int,
    books: Iterable[Book],
) -> None:
    conn.executemany(
        "INSERT INTO books (detection_id, title, author) VALUES (?, ?, ?)",
        [(detection_id, book.title, book.author) for book in books],
    )


def list_books(conn: sqlite3.Connection) -> list[sqlite3.Row]:
    previous_factory = conn.row_factory
    conn.row_factory = sqlite3.Row
    try:
        cursor = conn.execute(
            "SELECT id, detection_id, title, author, created_at FROM books ORDER BY id DESC"
        )
        return list(cursor.fetchall())
    finally:
        conn.row_factory = previous_factory
