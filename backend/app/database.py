from __future__ import annotations

import sqlite3
from contextlib import closing
from pathlib import Path
from typing import Iterable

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
