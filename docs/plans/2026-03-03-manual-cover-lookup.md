# Manual Cover Lookup Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Trigger cover downloads for manual book additions (including assistant tool calls) while keeping `images.stored_path` as the mocked manual sentinel, and attempt enrichment for assistant tool additions.

**Architecture:** Manual adds create a detection with `images.stored_path = "assistant://manual"`. We will keep that sentinel unchanged, but schedule cover downloads for any ISBNs present on manual additions. Add a shared sync wrapper near `fetch_cover` in `backend/app/services/enrichment.py` so synchronous callers can enqueue it (BackgroundTasks or a lightweight thread). For assistant tool `add_books`, attempt enrichment for each entry by calling `enrich_book(title, author)` and filling missing ISBNs from the result (do not overwrite non-empty ISBNs). No DB schema changes and no updates to `images.stored_path`.

**Tech Stack:** FastAPI, pytest, sqlite3 helpers, httpx (existing), `BackgroundTasks`, threading/asyncio.

---

### Task 1: Add failing tests for manual cover lookup + enrichment

**Files:**
- Modify: `backend/tests/test_assistant_tools.py`
- Modify: `backend/tests/test_main.py`

**Step 1: Write failing test for assistant tool add_books scheduling and enrichment**

Add to `backend/tests/test_assistant_tools.py`:

```python
def test_dispatch_add_books_queues_cover_fetches(tmp_path, monkeypatch):
    _init_db(tmp_path, monkeypatch)
    covers_dir = tmp_path / "covers"
    monkeypatch.setenv("COVERS_DIR", str(covers_dir))

    calls = []

    def fake_run_fetch_cover_sync(isbn, covers_dir):
        calls.append((isbn, covers_dir))

    monkeypatch.setattr(enrichment, "run_fetch_cover_sync", fake_run_fetch_cover_sync)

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

    monkeypatch.setattr(enrichment, "run_fetch_cover_sync", lambda *_args, **_kwargs: None)
    monkeypatch.setattr(enrichment, "enrich_book", fake_enrich_book)

    result = dispatch_tool(
        "add_books",
        {"books": [{"title": "1984", "author": "George Orwell"}]},
        user_id=1,
    )

    assert result.books[0].isbn == "9780141182530"
```

**Step 2: Run test to verify it fails**

Run: `uv run pytest backend/tests/test_assistant_tools.py -v`
Expected: FAIL because `schedule_cover_fetches` / `enrich_book` are not used yet.

**Step 3: Write failing test for /api/books scheduling**

Add to `backend/tests/test_main.py`:

```python
def _init_db(tmp_path):
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with sqlite3.connect(db_path) as conn:
        conn.executescript(schema)
        conn.execute(
            (
                "INSERT INTO users (id, email, password_hash, password_salt, is_verified) "
                "VALUES (?, ?, ?, ?, 1)"
            ),
            (1, "seed@example.com", "hash", "salt"),
        )
        conn.commit()
    return db_path


def test_create_book_queues_cover_fetches(tmp_path, monkeypatch):
    db_path = _init_db(tmp_path)
    covers_dir = tmp_path / "covers"
    monkeypatch.setenv("DB_PATH", str(db_path))
    monkeypatch.setenv("COVERS_DIR", str(covers_dir))

    calls = []

    def fake_run_fetch_cover_sync(isbn, covers_dir):
        calls.append((isbn, covers_dir))

    monkeypatch.setattr(main_module, "run_fetch_cover_sync", fake_run_fetch_cover_sync)

    app = main_module.create_app()
    app.dependency_overrides[main_module.require_user] = _fake_require_user
    client = TestClient(app)

    response = client.post(
        "/api/books",
        json={"title": "Manual", "author": "Author", "isbn": "9780441172719"},
    )
    assert response.status_code == 201
    assert calls == [("9780441172719", str(covers_dir))]
```

**Step 4: Run test to verify it fails**

Run: `uv run pytest backend/tests/test_main.py -v`
Expected: FAIL because the route does not call `schedule_cover_fetches` yet.

### Task 2: Implement shared sync wrapper for cover fetches

**Files:**
- Modify: `backend/app/services/enrichment.py`

**Step 1: Add shared sync wrapper**

Add the following near `fetch_cover` in `backend/app/services/enrichment.py`:

```python
import asyncio


def run_fetch_cover_sync(isbn: str, covers_dir: str) -> None:
    asyncio.run(fetch_cover(isbn, covers_dir))
```

**Step 2: Run the tests to verify failures move**

Run: `uv run pytest backend/tests/test_assistant_tools.py -v`
Expected: still FAIL (tool not wired yet).

### Task 3: Wire enrichment + scheduling into manual add flows

**Files:**
- Modify: `backend/app/services/tools.py`
- Modify: `backend/app/main.py`

**Step 1: Call run_fetch_cover_sync from assistant tool add_books**

In `backend/app/services/tools.py`, import `run_fetch_cover_sync` and call it after inserting books (using a lightweight background thread):

```python
from backend.app.services.enrichment import run_fetch_cover_sync

    for isbn in [book.isbn for book in books_to_insert]:
        if not isbn:
            continue
        thread = threading.Thread(target=run_fetch_cover_sync, args=(isbn, config.get_covers_dir()), daemon=True)
        thread.start()
```

**Step 2: Attempt enrichment for assistant tool add_books**

In `backend/app/services/tools.py`, import `enrichment` and update `_add_books` to attempt enrichment for each entry before inserting:

```python
from backend.app.services import enrichment

        if not isbn:
            enrichment_result = enrichment.enrich_book(title, author)
            isbn = enrichment_result.isbn or isbn
```

**Step 3: Call run_fetch_cover_sync from /api/books**

In `backend/app/main.py`, update `create_book` signature to accept `background_tasks: BackgroundTasks` and call:

```python
if created.isbn:
    background_tasks.add_task(run_fetch_cover_sync, created.isbn, config.get_covers_dir())
```

**Step 4: Run tests to verify pass**

Run: `uv run pytest backend/tests/test_assistant_tools.py -v`
Expected: PASS

Run: `uv run pytest backend/tests/test_main.py -v`
Expected: PASS

### Task 4: Full verification and documentation

**Files:**
- Modify: `PROGRESS.md`

**Step 1: Update progress log**

Add a new entry under today’s IST date noting manual cover lookup scheduling for manual adds (no stored_path updates).

**Step 2: Run full verification**

Run: `make check`
Expected: PASS

**Step 3: Commit**

```bash
git add backend/app/services/enrichment.py backend/app/services/tools.py backend/app/main.py \
  backend/tests/test_assistant_tools.py backend/tests/test_main.py PROGRESS.md
git commit -m "feat: queue manual cover downloads"
```
