from __future__ import annotations

import sqlite3
from contextlib import closing
from pathlib import Path
from typing import Iterable

from backend.app.schemas import Book

REQUIRED_TABLES = frozenset({"images", "detections", "books"})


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


def connect(db_path: str) -> sqlite3.Connection:
    connection = sqlite3.connect(db_path)
    with closing(connection.cursor()) as cursor:
        cursor.execute("PRAGMA foreign_keys = ON")
    return connection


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
