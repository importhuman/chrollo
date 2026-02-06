import json
import sqlite3
from pathlib import Path

from backend.app import database
from backend.app.schemas import Book


def test_database_helpers(tmp_path):
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    conn = sqlite3.connect(db_path)
    conn.executescript(schema)

    assert database.is_db_initialized(str(db_path))

    with database.connect(str(db_path)) as conn:
        image_id = database.insert_image(conn, "data/uploads/test.jpg")
        detection_id = database.insert_detection(
            conn,
            image_id,
            "gemini/gemini-3-flash-preview",
            '{"books": []}',
        )
        database.insert_books(conn, detection_id, [Book(title="A", author="B")])

        assert conn.execute("SELECT COUNT(*) FROM images").fetchone()[0] == 1
        assert conn.execute("SELECT COUNT(*) FROM detections").fetchone()[0] == 1
        assert conn.execute("SELECT COUNT(*) FROM books").fetchone()[0] == 1


def test_list_books_returns_inserted_rows(tmp_path):
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    conn = sqlite3.connect(db_path)
    conn.executescript(schema)

    assert database.is_db_initialized(str(db_path))

    with database.connect(str(db_path)) as conn:
        image_id = database.insert_image(conn, "data/uploads/test.jpg")
        detection_id = database.insert_detection(
            conn,
            image_id,
            "gemini/gemini-3-flash-preview",
            '{"books": []}',
        )
        database.insert_books(
            conn,
            detection_id,
            [Book(title="T1", author="A1"), Book(title="T2", author="A2")],
        )

        rows = database.list_books(conn)
        titles_and_authors = [(row["title"], row["author"]) for row in rows]
        assert titles_and_authors == [("T2", "A2"), ("T1", "A1")]


def test_insert_books_treats_string_tags_as_empty_list(tmp_path):
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    conn = sqlite3.connect(db_path)
    conn.executescript(schema)

    with database.connect(str(db_path)) as conn:
        image_id = database.insert_image(conn, "data/uploads/test.jpg")
        detection_id = database.insert_detection(
            conn,
            image_id,
            "gemini/gemini-3-flash-preview",
            '{"books": []}',
        )
        database.insert_books(
            conn,
            detection_id,
            [
                Book(
                    title="Title",
                    author="Author",
                    metadata={"status": "reading", "tags": "fiction"},
                )
            ],
        )

        metadata_raw = conn.execute("SELECT metadata FROM books").fetchone()[0]

    assert json.loads(metadata_raw) == {"status": "reading", "tags": []}
