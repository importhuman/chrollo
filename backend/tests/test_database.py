import sqlite3
from pathlib import Path

from backend.app import database
from backend.app.schemas import Book, DetectionResult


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
