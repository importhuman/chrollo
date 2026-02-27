import json
import sqlite3
from contextlib import closing
from pathlib import Path

from backend.app.schemas import DetectionResult
from backend.app.services.library import delete_book, list_books, update_book
from backend.app.services.persistence import persist_detection_success


def _seed_library(tmp_path, monkeypatch, title="Persisted"):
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
    uploads.mkdir()
    monkeypatch.setenv("CHROLLO_DB_PATH", str(db_path))
    monkeypatch.setenv("CHROLLO_UPLOADS_DIR", str(uploads))

    image_path = tmp_path / "book.jpg"
    image_path.write_bytes(b"fake image")
    detection_result = DetectionResult.model_validate({"books": [{"title": title, "author": "Author"}]})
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

    update_book(
        book_id,
        title="Filtered",
        author="Author",
        isbn="123",
        notes="Note",
        reading_status="reading",
        tags=["fiction"],
        genres=[],
        user_id=1,
    )

    filtered = list_books(status="reading", user_id=1)
    assert len(filtered) == 1
    book = filtered[0]
    assert book.metadata.reading_status == "reading"
    assert book.metadata.tags == ["fiction"]
    assert book.notes == "Note"


def test_update_book_updates_columns(tmp_path, monkeypatch):
    db_path, book_id = _seed_library(tmp_path, monkeypatch, title="Updatable")

    updated = update_book(
        book_id,
        title="Updatable",
        author="Author",
        isbn="9780345391803",
        notes="Updated notes",
        reading_status="completed",
        tags=["favorite", "sci-fi"],
        genres=[],
        user_id=1,
    )
    assert updated is not None
    assert updated.isbn == "9780345391803"
    assert updated.notes == "Updated notes"
    assert updated.metadata.reading_status == "completed"
    assert updated.metadata.tags == ["favorite", "sci-fi"]
    assert updated.metadata.genres == []


def test_delete_book_removes_record(tmp_path, monkeypatch):
    from backend.app.services.library import list_books

    db_path, book_id = _seed_library(tmp_path, monkeypatch, title="Disposable")

    deleted = delete_book(book_id, user_id=1)
    assert deleted == 1

    with closing(sqlite3.connect(db_path)) as conn:
        assert conn.execute("SELECT deleted_at FROM books WHERE id = ?", (book_id,)).fetchone()[0] is not None

    books = list_books(user_id=1)
    assert len(books) == 0


def test_update_book_ignores_deleted_rows(tmp_path, monkeypatch):
    db_path, book_id = _seed_library(tmp_path, monkeypatch, title="Archived")

    deleted = delete_book(book_id, user_id=1)
    assert deleted == 1

    updated = update_book(
        book_id,
        title="Archived",
        author="Author",
        isbn="9780345391803",
        notes="Updated notes",
        reading_status="completed",
        tags=["favorite", "sci-fi"],
        genres=[],
        user_id=1,
    )
    assert updated is None

    with closing(sqlite3.connect(db_path)) as conn:
        assert conn.execute("SELECT deleted_at FROM books WHERE id = ?", (book_id,)).fetchone()[0] is not None


def test_delete_book_ignores_already_deleted_rows(tmp_path, monkeypatch):
    db_path, book_id = _seed_library(tmp_path, monkeypatch, title="Disposable")

    deleted = delete_book(book_id, user_id=1)
    assert deleted == 1

    deleted_again = delete_book(book_id, user_id=1)
    assert deleted_again == 0

    with closing(sqlite3.connect(db_path)) as conn:
        assert conn.execute("SELECT deleted_at FROM books WHERE id = ?", (book_id,)).fetchone()[0] is not None


def test_delete_book_scoped_to_user(tmp_path, monkeypatch):
    db_path, book_id = _seed_library(tmp_path, monkeypatch, title="Scoped")

    deleted = delete_book(book_id, user_id=2)
    assert deleted == 0

    with closing(sqlite3.connect(db_path)) as conn:
        row = conn.execute(
            "SELECT deleted_at FROM books WHERE id = ? AND user_id = ?",
            (book_id, 1),
        ).fetchone()
    assert row[0] is None


def test_update_book_scoped_to_user(tmp_path, monkeypatch):
    db_path, book_id = _seed_library(tmp_path, monkeypatch, title="Scoped")

    updated = update_book(
        book_id,
        title="Scoped",
        author="Author",
        isbn="123",
        notes="Updated",
        reading_status="reading",
        tags=["tag"],
        genres=["genre"],
        user_id=2,
    )
    assert updated is None

    with closing(sqlite3.connect(db_path)) as conn:
        row = conn.execute("SELECT title, author, isbn, notes, metadata FROM books WHERE id = ?", (book_id,)).fetchone()
    metadata = json.loads(row[4])
    assert row[0] == "Scoped"
    assert row[1] == "Author"
    assert row[2] is None
    assert row[3] is None
    assert metadata["reading_status"] is None
    assert metadata["tags"] == []
    assert metadata["genres"] == []
