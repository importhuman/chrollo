import json
import sqlite3
from contextlib import closing
from pathlib import Path

from backend.app import config
from backend.app.services import enrichment
from backend.app.services import tools as tools_service
from backend.app.services.tools import dispatch_tool


def _init_db(tmp_path, monkeypatch):
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)
        conn.execute(
            ("INSERT INTO users (id, email, password_hash, password_salt, is_verified) VALUES (?, ?, ?, ?, 1)"),
            (1, "seed@example.com", "hash", "salt"),
        )
        conn.execute(
            ("INSERT INTO users (id, email, password_hash, password_salt, is_verified) VALUES (?, ?, ?, ?, 1)"),
            (2, "other@example.com", "hash", "salt"),
        )
        conn.commit()
    monkeypatch.setenv("DB_PATH", str(db_path))
    return db_path


def test_default_allowed_tools_exclude_detect_books(monkeypatch):
    monkeypatch.delenv("ALLOWED_TOOLS", raising=False)
    allowed = config.get_allowed_tools()
    assert "detect_books" not in allowed
    assert {
        "add_books",
        "update_books",
        "delete_books",
        "list_books",
    }.issubset(allowed)


def test_dispatch_add_book_is_not_registered(tmp_path, monkeypatch):
    _init_db(tmp_path, monkeypatch)

    result = dispatch_tool(
        "add_book",
        {"title": "Dune", "author": "Frank Herbert"},
        user_id=1,
    )

    assert result.payload["status"] == "unknown_tool"


def test_dispatch_add_books_creates_single(tmp_path, monkeypatch):
    db_path = _init_db(tmp_path, monkeypatch)

    result = dispatch_tool(
        "add_books",
        {
            "books": [
                {
                    "title": "Dune",
                    "author": "Frank Herbert",
                    "isbn": "9780441172719",
                    "notes": "Arrakis",
                    "metadata": {"reading_status": "reading", "tags": ["sci-fi"]},
                }
            ]
        },
        user_id=1,
    )

    assert result.tool == "add_books"
    assert result.books[0].title == "Dune"

    with closing(sqlite3.connect(db_path)) as conn:
        row = conn.execute("SELECT title, author, isbn, notes, metadata, user_id FROM books").fetchone()
        image_row = conn.execute("SELECT stored_path FROM images").fetchone()
    metadata = json.loads(row[4])
    assert row[0] == "Dune"
    assert row[1] == "Frank Herbert"
    assert row[2] == "9780441172719"
    assert row[3] == "Arrakis"
    assert metadata["reading_status"] == "reading"
    assert metadata["tags"] == ["sci-fi"]
    assert row[5] == 1
    assert image_row[0] == "assistant://manual"


def test_dispatch_add_books_queues_cover_fetches(tmp_path, monkeypatch):
    _init_db(tmp_path, monkeypatch)
    covers_dir = tmp_path / "covers"
    monkeypatch.setenv("COVERS_DIR", str(covers_dir))

    calls = []

    def fake_run_fetch_cover_sync(isbn, covers_dir):
        calls.append((isbn, covers_dir))

    class _ImmediateThread:
        def __init__(self, *, target, args=(), daemon=None):
            self._target = target
            self._args = args
            self._daemon = daemon

        def start(self):
            self._target(*self._args)

    monkeypatch.setattr(tools_service, "run_fetch_cover_sync", fake_run_fetch_cover_sync)
    monkeypatch.setattr(tools_service.threading, "Thread", _ImmediateThread)

    dispatch_tool(
        "add_books",
        {
            "books": [
                {
                    "title": "Dune",
                    "author": "Frank Herbert",
                    "isbn": "9780441172719",
                }
            ]
        },
        user_id=1,
    )

    assert calls == [("9780441172719", str(covers_dir))]


def test_dispatch_add_books_attempts_enrichment(tmp_path, monkeypatch):
    _init_db(tmp_path, monkeypatch)

    def fake_enrich_book(title, author):
        return enrichment.EnrichmentResult(
            title=title,
            author=author or "",
            isbn="9780141182530",
            confidence=0.9,
        )

    monkeypatch.setattr(tools_service, "run_fetch_cover_sync", lambda *_args, **_kwargs: None)
    monkeypatch.setattr(enrichment, "enrich_book", fake_enrich_book)

    result = dispatch_tool(
        "add_books",
        {"books": [{"title": "1984", "author": "George Orwell"}]},
        user_id=1,
    )

    assert result.books[0].isbn == "9780141182530"


def test_dispatch_add_books_creates_multiple(tmp_path, monkeypatch):
    db_path = _init_db(tmp_path, monkeypatch)

    result = dispatch_tool(
        "add_books",
        {
            "books": [
                {"title": "Book One", "author": "Author One"},
                {"title": "Book Two", "author": "Author Two"},
            ]
        },
        user_id=1,
    )

    assert result.payload["count"] == 2
    assert len(result.books) == 2

    with closing(sqlite3.connect(db_path)) as conn:
        rows = conn.execute("SELECT title FROM books ORDER BY id").fetchall()
    assert [row[0] for row in rows] == ["Book One", "Book Two"]


def test_dispatch_add_books_rejects_empty_title(tmp_path, monkeypatch):
    db_path = _init_db(tmp_path, monkeypatch)

    result = dispatch_tool(
        "add_books",
        {"books": [{"title": " "}, {"title": "Valid", "author": "A"}]},
        user_id=1,
    )

    assert result.payload["status"] == "invalid"
    with closing(sqlite3.connect(db_path)) as conn:
        count = conn.execute("SELECT COUNT(*) FROM books").fetchone()[0]
    assert count == 0


def test_dispatch_update_books_patch_semantics(tmp_path, monkeypatch):
    db_path = _init_db(tmp_path, monkeypatch)

    created = dispatch_tool(
        "add_books",
        {
            "books": [
                {
                    "title": "Original",
                    "author": "Author",
                    "isbn": "123",
                    "notes": "Keep",
                    "metadata": {
                        "reading_status": "reading",
                        "tags": ["old"],
                        "genres": ["classic"],
                    },
                }
            ]
        },
        user_id=1,
    )
    book_id = created.books[0].id

    result = dispatch_tool(
        "update_books",
        {
            "books": [
                {
                    "id": book_id,
                    "title": None,
                    "author": None,
                    "isbn": None,
                    "notes": None,
                    "metadata": {"tags": ["new"], "genres": ["updated"]},
                }
            ]
        },
        user_id=1,
    )

    assert result.books[0].title == "Original"
    assert result.books[0].author == ""
    assert result.books[0].isbn is None

    with closing(sqlite3.connect(db_path)) as conn:
        row = conn.execute(
            "SELECT title, author, isbn, notes, metadata FROM books WHERE id = ?",
            (book_id,),
        ).fetchone()
    metadata = json.loads(row[4])
    assert row[0] == "Original"
    assert row[1] == ""
    assert row[2] is None
    assert row[3] == "Keep"
    assert metadata["reading_status"] == "reading"
    assert metadata["tags"] == ["new"]
    assert metadata["genres"] == ["updated"]


def test_dispatch_update_books_rejects_empty_title_single(tmp_path, monkeypatch):
    db_path = _init_db(tmp_path, monkeypatch)

    created = dispatch_tool(
        "add_books",
        {"books": [{"title": "Original", "author": "Author"}]},
        user_id=1,
    )
    book_id = created.books[0].id

    result = dispatch_tool(
        "update_books",
        {"books": [{"id": book_id, "title": " "}]},
        user_id=1,
    )

    assert result.payload["status"] == "invalid"

    with closing(sqlite3.connect(db_path)) as conn:
        title = conn.execute("SELECT title FROM books WHERE id = ?", (book_id,)).fetchone()[0]
    assert title == "Original"


def test_dispatch_update_books_updates_multiple(tmp_path, monkeypatch):
    db_path = _init_db(tmp_path, monkeypatch)

    first = dispatch_tool(
        "add_books",
        {"books": [{"title": "First", "author": "A"}]},
        user_id=1,
    )
    second = dispatch_tool(
        "add_books",
        {"books": [{"title": "Second", "author": "B"}]},
        user_id=1,
    )

    result = dispatch_tool(
        "update_books",
        {
            "books": [
                {"id": first.books[0].id, "notes": "Note 1"},
                {"id": second.books[0].id, "isbn": "123"},
            ]
        },
        user_id=1,
    )

    assert result.payload["count"] == 2
    with closing(sqlite3.connect(db_path)) as conn:
        rows = conn.execute("SELECT notes, isbn FROM books ORDER BY id").fetchall()
    assert rows[0][0] == "Note 1"
    assert rows[1][1] == "123"


def test_dispatch_update_books_rejects_empty_title(tmp_path, monkeypatch):
    db_path = _init_db(tmp_path, monkeypatch)

    created = dispatch_tool(
        "add_books",
        {"books": [{"title": "Original", "author": "Author"}]},
        user_id=1,
    )

    result = dispatch_tool(
        "update_books",
        {"books": [{"id": created.books[0].id, "title": " "}]},
        user_id=1,
    )

    assert result.payload["status"] == "invalid"

    with closing(sqlite3.connect(db_path)) as conn:
        title = conn.execute("SELECT title FROM books").fetchone()[0]
    assert title == "Original"


def test_dispatch_delete_books_scoped_to_user(tmp_path, monkeypatch):
    db_path = _init_db(tmp_path, monkeypatch)

    created = dispatch_tool(
        "add_books",
        {"books": [{"title": "Keep", "author": "Author"}]},
        user_id=2,
    )
    book_id = created.books[0].id

    result = dispatch_tool("delete_books", {"ids": [book_id]}, user_id=1)
    assert result.books == []

    with closing(sqlite3.connect(db_path)) as conn:
        row = conn.execute(
            "SELECT deleted_at FROM books WHERE id = ? AND user_id = ?",
            (book_id, 2),
        ).fetchone()
    assert row[0] is None


def test_dispatch_delete_books_removes_multiple(tmp_path, monkeypatch):
    db_path = _init_db(tmp_path, monkeypatch)

    first = dispatch_tool(
        "add_books",
        {"books": [{"title": "First", "author": "A"}]},
        user_id=1,
    )
    second = dispatch_tool(
        "add_books",
        {"books": [{"title": "Second", "author": "B"}]},
        user_id=1,
    )

    result = dispatch_tool(
        "delete_books",
        {"ids": [first.books[0].id, second.books[0].id]},
        user_id=1,
    )

    assert result.payload["count"] == 2
    with closing(sqlite3.connect(db_path)) as conn:
        rows = conn.execute(
            "SELECT deleted_at FROM books WHERE user_id = ? ORDER BY id",
            (1,),
        ).fetchall()
    assert len(rows) == 2
    assert all(row[0] is not None for row in rows)


def test_dispatch_list_books_scoped_to_user(tmp_path, monkeypatch):
    _init_db(tmp_path, monkeypatch)

    dispatch_tool(
        "add_books",
        {"books": [{"title": "Mine", "author": "Author"}]},
        user_id=1,
    )
    dispatch_tool(
        "add_books",
        {"books": [{"title": "Theirs", "author": "Author"}]},
        user_id=2,
    )

    result = dispatch_tool("list_books", {}, user_id=1)
    assert len(result.books) == 1
    assert result.books[0].title == "Mine"
