import json
import sqlite3
from contextlib import closing
from pathlib import Path

from backend.app import config
from backend.app.services.tools import dispatch_tool


def _init_db(tmp_path, monkeypatch):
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
        conn.execute(
            (
                "INSERT INTO users "
                "(id, email, password_hash, password_salt, is_verified) "
                "VALUES (?, ?, ?, ?, 1)"
            ),
            (2, "other@example.com", "hash", "salt"),
        )
        conn.commit()
    monkeypatch.setenv("CHROLLO_DB_PATH", str(db_path))
    return db_path


def test_default_allowed_tools_include_assistant_tools(monkeypatch):
    monkeypatch.delenv("CHROLLO_ALLOWED_TOOLS", raising=False)
    allowed = config.get_allowed_tools()
    assert {
        "detect_books",
        "add_books",
        "update_books",
        "delete_books",
        "list_books",
        "find_duplicates",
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
        row = conn.execute(
            "SELECT title, author, isbn, notes, metadata, user_id FROM books"
        ).fetchone()
    metadata = json.loads(row[4])
    assert row[0] == "Dune"
    assert row[1] == "Frank Herbert"
    assert row[2] == "9780441172719"
    assert row[3] == "Arrakis"
    assert metadata["reading_status"] == "reading"
    assert metadata["tags"] == ["sci-fi"]
    assert row[5] == 1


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
        title = conn.execute(
            "SELECT title FROM books WHERE id = ?", (book_id,)
        ).fetchone()[0]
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
        remaining = conn.execute("SELECT COUNT(*) FROM books").fetchone()[0]
    assert remaining == 1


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
        remaining = conn.execute("SELECT COUNT(*) FROM books").fetchone()[0]
    assert remaining == 0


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


def test_dispatch_find_duplicates_matches_isbn_and_title_author(tmp_path, monkeypatch):
    _init_db(tmp_path, monkeypatch)

    dispatch_tool(
        "add_books",
        {
            "books": [
                {"title": "Dune", "author": "Frank Herbert", "isbn": "123"},
                {
                    "title": "Dune Messiah",
                    "author": "Frank Herbert",
                    "isbn": "123",
                },
                {"title": "Neuromancer", "author": "William Gibson"},
                {"title": "neuromancer", "author": "WILLIAM GIBSON"},
            ]
        },
        user_id=1,
    )

    result = dispatch_tool("find_duplicates", {}, user_id=1)
    duplicate_reasons = {entry["reason"] for entry in result.payload["duplicates"]}
    assert duplicate_reasons == {"isbn", "title_author"}
    for entry in result.payload["duplicates"]:
        assert len(entry["book_ids"]) == 2
