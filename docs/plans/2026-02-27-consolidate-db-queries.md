# Consolidate Database Queries Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Centralize straightforward SQL access into `backend/app/database.py` while keeping complex domain logic where it is.

**Architecture:** Add narrow helpers in `database.py` for common book/session queries and metadata fetches. Update services to call these helpers without changing business logic.

**Tech Stack:** Python, SQLite, Pytest

---

### Task 1: Add book query helpers to database.py

**Files:**
- Modify: `backend/app/database.py`
- Modify: `backend/tests/test_database.py`

**Step 1: Write the failing tests**

```python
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
```

**Step 2: Run test to verify it fails**

Run: `uv run pytest backend/tests/test_database.py::test_database_book_helpers -v`
Expected: FAIL with attribute error for missing database helpers.

**Step 3: Write minimal implementation**

```python
def list_books_by_detection(conn, detection_id, user_id):
    ...

def get_book_row(conn, book_id, user_id):
    ...

def update_book_row(conn, book_id, *, title, author, isbn, notes, metadata_json, user_id):
    ...

def soft_delete_book(conn, book_id, user_id):
    ...
```

**Step 4: Run test to verify it passes**

Run: `uv run pytest backend/tests/test_database.py::test_database_book_helpers -v`
Expected: PASS

**Step 5: Commit**

```bash
git add backend/app/database.py backend/tests/test_database.py
git commit -m "refactor: add database book helpers"
```

### Task 2: Add bulk helpers for detection/id filters

**Files:**
- Modify: `backend/app/database.py`
- Modify: `backend/tests/test_database.py`

**Step 1: Write the failing tests**

```python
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
```

**Step 2: Run test to verify it fails**

Run: `uv run pytest backend/tests/test_database.py::test_database_bulk_book_helpers -v`
Expected: FAIL with missing helper errors.

**Step 3: Write minimal implementation**

```python
def list_books_by_ids(conn, ids, user_id):
    ...

def soft_delete_books_by_ids(conn, ids, user_id):
    ...
```

**Step 4: Run test to verify it passes**

Run: `uv run pytest backend/tests/test_database.py::test_database_bulk_book_helpers -v`
Expected: PASS

**Step 5: Commit**

```bash
git add backend/app/database.py backend/tests/test_database.py
git commit -m "refactor: add bulk database helpers"
```

### Task 3: Add metadata/session helpers and migrate callers

**Files:**
- Modify: `backend/app/database.py`
- Modify: `backend/app/services/metadata.py`
- Modify: `backend/app/middleware/auth.py`
- Modify: `backend/tests/test_database.py`

**Step 1: Write the failing tests**

```python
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
```

**Step 2: Run test to verify it fails**

Run: `uv run pytest backend/tests/test_database.py::test_database_metadata_and_session_helpers -v`
Expected: FAIL with missing helper errors.

**Step 3: Write minimal implementation**

```python
def list_book_metadata_by_user(conn, user_id):
    ...

def update_session_expiry(conn, token, expires_at):
    ...
```

Update `metadata.get_user_metadata_vocabulary` and `middleware/auth.py` to use these helpers.

**Step 4: Run test to verify it passes**

Run: `uv run pytest backend/tests/test_database.py::test_database_metadata_and_session_helpers -v`
Expected: PASS

**Step 5: Commit**

```bash
git add backend/app/database.py backend/app/services/metadata.py backend/app/middleware/auth.py backend/tests/test_database.py
git commit -m "refactor: route metadata/session queries through database"
```

### Task 4: Migrate service callers to database helpers

**Files:**
- Modify: `backend/app/services/library.py`
- Modify: `backend/app/services/tools.py`
- Modify: `backend/app/services/persistence.py`

**Step 1: Write the failing test**

```python
def test_library_and_tools_use_database_helpers(tmp_path, monkeypatch):
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)
        conn.execute(
            (
                "INSERT INTO users (id, email, password_hash, password_salt, is_verified) "
                "VALUES (?, ?, ?, ?, 1)"
            ),
            (1, "seed@example.com", "hash", "salt"),
        )
        conn.commit()

    monkeypatch.setenv("CHROLLO_DB_PATH", str(db_path))
    created = persist_book(Book(title="Manual", author="Author"), user_id=1)
    assert created.title == "Manual"
```

**Step 2: Run test to verify it fails**

Run: `uv run pytest backend/tests/test_persistence_service.py::test_library_and_tools_use_database_helpers -v`
Expected: FAIL with duplicate/removed SQL if migration breaks.

**Step 3: Write minimal implementation**

Replace inline SQL in services with calls to database helpers added earlier.

**Step 4: Run test to verify it passes**

Run: `uv run pytest backend/tests/test_persistence_service.py::test_library_and_tools_use_database_helpers -v`
Expected: PASS

**Step 5: Commit**

```bash
git add backend/app/services/library.py backend/app/services/tools.py backend/app/services/persistence.py
git commit -m "refactor: route service queries through database"
```
