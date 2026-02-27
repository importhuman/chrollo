import json
import sqlite3
from contextlib import closing
from pathlib import Path

from backend.app import database
from backend.app.schemas import Book


def _insert_user(conn: sqlite3.Connection, user_id: int) -> None:
    conn.execute(
        ("INSERT INTO users (id, email, password_hash, password_salt) VALUES (?, ?, ?, ?)"),
        (user_id, f"user{user_id}@example.com", "hash", "salt"),
    )


def test_database_helpers(tmp_path):
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)

    assert database.is_db_initialized(str(db_path))

    with database.connect(str(db_path)) as conn:
        _insert_user(conn, 42)
        image_id = database.insert_image(conn, "data/uploads/test.jpg", user_id=42)
        detection_id = database.insert_detection(
            conn,
            image_id,
            "gemini/gemini-3-flash-preview",
            '{"books": []}',
            user_id=42,
        )
        database.insert_books(
            conn,
            detection_id,
            [Book(title="A", author="B")],
            user_id=42,
        )

        assert conn.execute("SELECT COUNT(*) FROM images").fetchone()[0] == 1
        assert conn.execute("SELECT COUNT(*) FROM detections").fetchone()[0] == 1
        assert conn.execute("SELECT COUNT(*) FROM books").fetchone()[0] == 1
        assert conn.execute("SELECT user_id FROM images").fetchone()[0] == 42
        assert conn.execute("SELECT user_id FROM detections").fetchone()[0] == 42
        assert conn.execute("SELECT user_id FROM books").fetchone()[0] == 42


def test_list_books_returns_inserted_rows(tmp_path):
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)

    assert database.is_db_initialized(str(db_path))

    with database.connect(str(db_path)) as conn:
        _insert_user(conn, 1)
        image_id = database.insert_image(conn, "data/uploads/test.jpg", user_id=1)
        detection_id = database.insert_detection(
            conn,
            image_id,
            "gemini/gemini-3-flash-preview",
            '{"books": []}',
            user_id=1,
        )
        database.insert_books(
            conn,
            detection_id,
            [Book(title="T1", author="A1"), Book(title="T2", author="A2")],
            user_id=1,
        )

        rows = database.list_books(conn, user_id=1)
        titles_and_authors = [(row["title"], row["author"]) for row in rows]
        assert titles_and_authors == [("T2", "A2"), ("T1", "A1")]


def test_insert_books_sanitizes_metadata(tmp_path):
    """Verify insert_books strips bad tags and deduplicates."""
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)

    with database.connect(str(db_path)) as conn:
        _insert_user(conn, 7)
        image_id = database.insert_image(conn, "data/uploads/test.jpg", user_id=7)
        detection_id = database.insert_detection(
            conn,
            image_id,
            "gemini/gemini-3-flash-preview",
            '{"books": []}',
            user_id=7,
        )
        database.insert_books(
            conn,
            detection_id,
            [
                Book(
                    title="Title",
                    author="Author",
                    metadata={
                        "reading_status": "reading",
                        "tags": ["fiction", "fiction", " "],
                    },
                )
            ],
            user_id=7,
        )

        metadata_raw = conn.execute("SELECT metadata FROM books").fetchone()[0]

    assert json.loads(metadata_raw) == {
        "reading_status": "reading",
        "tags": ["fiction"],
        "genres": [],
    }


def test_database_book_helpers(tmp_path):
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)

    with database.connect(str(db_path)) as conn:
        _insert_user(conn, 1)
        image_id = database.insert_image(conn, "data/uploads/test.jpg", user_id=1)
        detection_id = database.insert_detection(
            conn,
            image_id,
            "gemini/gemini-3-flash-preview",
            '{"books": []}',
            user_id=1,
        )
        database.insert_books(
            conn,
            detection_id,
            [Book(title="T1", author="A1"), Book(title="T2", author="A2")],
            user_id=1,
        )

        rows = database.list_books_by_detection(conn, detection_id, user_id=1)
        assert [row["title"] for row in rows] == ["T1", "T2"]

        row = database.get_book_row(conn, rows[0]["id"], user_id=1)
        assert row is not None

        updated_row = database.update_book_row(
            conn,
            rows[0]["id"],
            title="Updated",
            author="Author",
            isbn=None,
            notes=None,
            metadata_json="{}",
            user_id=1,
        )
        assert updated_row is not None
        assert updated_row["title"] == "Updated"

        deleted = database.soft_delete_book(conn, rows[1]["id"], user_id=1)
        assert deleted == 1


def test_database_bulk_book_helpers(tmp_path):
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)

    with database.connect(str(db_path)) as conn:
        _insert_user(conn, 1)
        image_id = database.insert_image(conn, "data/uploads/test.jpg", user_id=1)
        detection_id = database.insert_detection(
            conn,
            image_id,
            "gemini/gemini-3-flash-preview",
            '{"books": []}',
            user_id=1,
        )
        database.insert_books(
            conn,
            detection_id,
            [Book(title="T1", author="A1"), Book(title="T2", author="A2")],
            user_id=1,
        )

        rows = database.list_books_by_detection(conn, detection_id, user_id=1)
        ids = [row["id"] for row in rows]
        selected = database.list_books_by_ids(conn, ids, user_id=1)
        assert len(selected) == 2

        database.soft_delete_books_by_ids(conn, ids, user_id=1)
        remaining = database.list_books_by_ids(conn, ids, user_id=1)
        assert remaining == []


def test_database_metadata_and_session_helpers(tmp_path):
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)

    with database.connect(str(db_path)) as conn:
        _insert_user(conn, 1)
        image_id = database.insert_image(conn, "data/uploads/test.jpg", user_id=1)
        detection_id = database.insert_detection(
            conn,
            image_id,
            "gemini/gemini-3-flash-preview",
            '{"books": []}',
            user_id=1,
        )
        database.insert_books(
            conn,
            detection_id,
            [Book(title="T1", author="A1")],
            user_id=1,
        )

        metadata_values = database.list_book_metadata_by_user(conn, user_id=1)
        assert len(metadata_values) == 1

        conn.execute(
            "INSERT INTO sessions (user_id, session_token, expires_at, created_at) VALUES (?, ?, ?, ?)",
            (1, "token", "2026-02-27T10:00:00", "2026-02-27T09:00:00"),
        )
        database.update_session_expiry(conn, "token", "2026-02-28T10:00:00")
        row = conn.execute("SELECT expires_at FROM sessions WHERE session_token = ?", ("token",)).fetchone()
        assert row[0] == "2026-02-28T10:00:00"
