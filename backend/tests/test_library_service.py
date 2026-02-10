import json
import sqlite3
from contextlib import closing
from pathlib import Path

from backend.app.schemas import DetectionResult
from backend.app.services.library import delete_book, list_books, update_book_metadata
from backend.app.services.persistence import persist_detection_success


def _seed_library(tmp_path, monkeypatch, title="Persisted"):
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)
        conn.execute(
            (
                "INSERT INTO users "
                "(id, email, password_hash, password_salt, is_verified) "
                "VALUES (?, ?, ?, ?, 1)"
            ),
            (1, "seed@example.com", "hash", "salt"),
        )
        conn.commit()
    uploads = tmp_path / "uploads"
    uploads.mkdir()
    monkeypatch.setenv("CHROLLO_DB_PATH", str(db_path))
    monkeypatch.setenv("CHROLLO_UPLOADS_DIR", str(uploads))

    image_path = tmp_path / "book.jpg"
    image_path.write_bytes(b"fake image")
    detection_result = DetectionResult.model_validate(
        {"books": [{"title": title, "author": "Author"}]}
    )
    _, _ = persist_detection_success(
        str(image_path),
        "gemini/gemini-3-flash-preview",
        json.dumps({"books": [{"title": title, "author": "Author"}]}),
        detection_result,
        user_id=1,
    )

    with closing(sqlite3.connect(db_path)) as conn:
        book_id = conn.execute("SELECT id FROM books").fetchone()[0]

    return db_path, book_id


def test_library_list_filters_by_status(tmp_path, monkeypatch):
    db_path, book_id = _seed_library(tmp_path, monkeypatch, title="Filtered")

    update_book_metadata(
        book_id,
        reading_status="reading",
        tags=["fiction"],
        notes="Note",
        isbn="123",
    )

    filtered = list_books(status="reading", user_id=1)
    assert len(filtered) == 1
    book = filtered[0]
    assert book.metadata.reading_status == "reading"
    assert book.metadata.tags == ["fiction"]
    assert book.notes == "Note"


def test_update_book_metadata_updates_columns(tmp_path, monkeypatch):
    db_path, book_id = _seed_library(tmp_path, monkeypatch, title="Updatable")

    updated = update_book_metadata(
        book_id,
        isbn="9780345391803",
        reading_status="completed",
        notes="Updated notes",
        tags=["favorite", "sci-fi"],
    )
    assert updated == 1

    with closing(sqlite3.connect(db_path)) as conn:
        row = conn.execute("SELECT isbn, notes, metadata FROM books").fetchone()
    metadata = json.loads(row[2])
    assert row[0] == "9780345391803"
    assert row[1] == "Updated notes"
    assert metadata["reading_status"] == "completed"
    assert metadata["tags"] == ["favorite", "sci-fi"]
    assert metadata.get("genres") == []


def test_delete_book_removes_record(tmp_path, monkeypatch):
    db_path, book_id = _seed_library(tmp_path, monkeypatch, title="Disposable")

    deleted = delete_book(book_id)
    assert deleted == 1

    with closing(sqlite3.connect(db_path)) as conn:
        assert conn.execute("SELECT COUNT(*) FROM books").fetchone()[0] == 0
