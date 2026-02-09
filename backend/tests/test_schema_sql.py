import sqlite3
from contextlib import closing
from pathlib import Path

from backend.app.database import REQUIRED_TABLES


def test_schema_sql_creates_tables(tmp_path):
    db_path = tmp_path / "test.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)
        rows = conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
        ).fetchall()
    names = {r[0] for r in rows}
    assert REQUIRED_TABLES.issubset(names)


def test_schema_sql_creates_auth_tables(tmp_path):
    db_path = tmp_path / "test.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)
        rows = conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
        ).fetchall()
    names = {r[0] for r in rows}
    assert {
        "users",
        "sessions",
        "email_verification_tokens",
        "password_reset_tokens",
    }.issubset(names)


def test_schema_sql_adds_user_id_columns(tmp_path):
    db_path = tmp_path / "test.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)
        image_columns = {
            row[1] for row in conn.execute("PRAGMA table_info(images)").fetchall()
        }
        detection_columns = {
            row[1] for row in conn.execute("PRAGMA table_info(detections)").fetchall()
        }
        book_columns = {
            row[1] for row in conn.execute("PRAGMA table_info(books)").fetchall()
        }

    assert "user_id" in image_columns
    assert "user_id" in detection_columns
    assert "user_id" in book_columns
