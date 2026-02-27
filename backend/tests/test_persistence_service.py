import json
import sqlite3
from contextlib import closing
from pathlib import Path

import pytest

from backend.app.schemas import Book, DetectionResult
from backend.app.services.persistence import persist_book, persist_detection_success


def make_detection_result():
    return DetectionResult.model_validate(
        {
            "books": [
                {"title": "Alpha", "author": "Beta"},
            ]
        }
    )


def test_persistence_success(tmp_path, monkeypatch):
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)
        conn.execute(
            ("INSERT INTO users (id, email, password_hash, password_salt, is_verified) VALUES (?, ?, ?, ?, 1)"),
            (1, "seed@example.com", "hash", "salt"),
        )
        conn.commit()

    uploads = tmp_path / "uploads"
    monkeypatch.setenv("CHROLLO_DB_PATH", str(db_path))
    monkeypatch.setenv("CHROLLO_UPLOADS_DIR", str(uploads))

    image_path = tmp_path / "image.jpg"
    image_path.write_bytes(b"fake image data")

    detection_result = make_detection_result()
    raw_json = '{"books": [{"title": "Alpha", "author": "Beta"}]}'

    detection_id, isbns = persist_detection_success(
        str(image_path),
        "gemini/gemini-3-flash-preview",
        raw_json,
        detection_result,
        user_id=1,
    )

    assert isbns == []

    stored_files = list(uploads.iterdir())
    assert len(stored_files) == 1
    assert stored_files[0].read_bytes() == b"fake image data"

    with closing(sqlite3.connect(db_path)) as conn:
        assert conn.execute("SELECT COUNT(*) FROM images").fetchone()[0] == 1
        assert conn.execute("SELECT COUNT(*) FROM detections").fetchone()[0] == 1
        assert conn.execute("SELECT COUNT(*) FROM books").fetchone()[0] == 1
        notes_value, metadata_value = conn.execute("SELECT notes, metadata FROM books").fetchone()
        assert notes_value is None
        assert json.loads(metadata_value) == {
            "reading_status": None,
            "tags": [],
            "genres": [],
        }

        assert isinstance(detection_id, int)
        assert conn.execute("SELECT COUNT(*) FROM detections WHERE id = ?", (detection_id,)).fetchone()[0] == 1


def test_persist_detection_requires_user_id(tmp_path, monkeypatch):
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)
        conn.execute(
            ("INSERT INTO users (id, email, password_hash, password_salt, is_verified) VALUES (?, ?, ?, ?, 1)"),
            (1, "seed@example.com", "hash", "salt"),
        )
        conn.commit()

    uploads = tmp_path / "uploads"
    monkeypatch.setenv("CHROLLO_DB_PATH", str(db_path))
    monkeypatch.setenv("CHROLLO_UPLOADS_DIR", str(uploads))

    image_path = tmp_path / "image.jpg"
    image_path.write_bytes(b"fake image data")

    detection_result = make_detection_result()
    raw_json = '{"books": [{"title": "Alpha", "author": "Beta"}]}'

    with pytest.raises(TypeError):
        persist_detection_success(
            str(image_path),
            "gemini/gemini-3-flash-preview",
            raw_json,
            detection_result,
        )


def test_persistence_ignores_blank_books(tmp_path, monkeypatch):
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)
        conn.execute(
            ("INSERT INTO users (id, email, password_hash, password_salt, is_verified) VALUES (?, ?, ?, ?, 1)"),
            (1, "seed@example.com", "hash", "salt"),
        )
        conn.commit()

    uploads = tmp_path / "uploads"
    monkeypatch.setenv("CHROLLO_DB_PATH", str(db_path))
    monkeypatch.setenv("CHROLLO_UPLOADS_DIR", str(uploads))

    image_path = tmp_path / "image.jpg"
    image_path.write_bytes(b"fake image data")

    detection_result = DetectionResult.model_validate(
        {
            "books": [
                {"title": "", "author": ""},
                {"title": "Non-empty", "author": "Author"},
            ]
        }
    )
    raw_json = '{"books": [{"title": "", "author": ""}, {"title": "Non-empty", "author": "Author"}]}'

    _, _ = persist_detection_success(
        str(image_path),
        "gemini/gemini-3-flash-preview",
        raw_json,
        detection_result,
        user_id=1,
    )

    with closing(sqlite3.connect(db_path)) as conn:
        rows = conn.execute("SELECT title, author FROM books").fetchall()
    assert rows == [("Non-empty", "Author")]


def test_persist_book_uses_manual_image_path(tmp_path, monkeypatch):
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)
        conn.execute(
            ("INSERT INTO users (id, email, password_hash, password_salt, is_verified) VALUES (?, ?, ?, ?, 1)"),
            (1, "seed@example.com", "hash", "salt"),
        )
        conn.commit()

    monkeypatch.setenv("CHROLLO_DB_PATH", str(db_path))

    created = persist_book(
        Book(title="Manual", author="Author"),
        user_id=1,
    )
    assert created.title == "Manual"

    with closing(sqlite3.connect(db_path)) as conn:
        stored_path = conn.execute("SELECT stored_path FROM images").fetchone()[0]

    assert stored_path == "assistant://manual"


def test_metadata_sanitization_keeps_allowed_keys(tmp_path, monkeypatch):
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)
        conn.execute(
            ("INSERT INTO users (id, email, password_hash, password_salt, is_verified) VALUES (?, ?, ?, ?, 1)"),
            (1, "seed@example.com", "hash", "salt"),
        )
        conn.commit()

    uploads = tmp_path / "uploads"
    monkeypatch.setenv("CHROLLO_DB_PATH", str(db_path))
    monkeypatch.setenv("CHROLLO_UPLOADS_DIR", str(uploads))

    image_path = tmp_path / "image.jpg"
    image_path.write_bytes(b"fake image data")

    detection_result = DetectionResult.model_validate(
        {
            "books": [
                {
                    "title": "Custom",
                    "author": "Author",
                    "metadata": {
                        "reading_status": "custom",
                        "tags": ["tag"],
                        "genres": ["cozy mystery"],
                        "extra": "drop",
                    },
                }
            ]
        }
    )
    raw_json = json.dumps(
        {"books": [{"title": "Custom", "author": "Author"}]},
        ensure_ascii=False,
    )

    _, _ = persist_detection_success(
        str(image_path),
        "gemini/gemini-3-flash-preview",
        raw_json,
        detection_result,
        user_id=1,
    )

    with closing(sqlite3.connect(db_path)) as conn:
        metadata_value = conn.execute("SELECT metadata FROM books").fetchone()[0]
    payload = json.loads(metadata_value)
    assert payload == {
        "reading_status": "custom",
        "tags": ["tag"],
        "genres": ["cozy mystery"],
    }


def test_library_and_tools_use_database_helpers(tmp_path, monkeypatch):
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)
        conn.execute(
            ("INSERT INTO users (id, email, password_hash, password_salt, is_verified) VALUES (?, ?, ?, ?, 1)"),
            (1, "seed@example.com", "hash", "salt"),
        )
        conn.commit()

    monkeypatch.setenv("CHROLLO_DB_PATH", str(db_path))
    created = persist_book(Book(title="Manual", author="Author"), user_id=1)
    assert created.title == "Manual"
