# Phase 2: Persistence Layer Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Persist successful book detections locally in SQLite, copying input images into an app-managed `data/uploads/` directory, while keeping CLI output unchanged (titles/authors only).

**Architecture:** Add a small persistence layer around raw `sqlite3` with explicit SQL, and a storage helper that copies images into `data/uploads/`. The CLI will (1) validate DB schema exists (manual init required), (2) run detection, (3) on success copy image + write rows in a single transaction.

**Tech Stack:** Python 3.14 + stdlib `sqlite3`, raw SQL schema file, uv, pytest, ruff, Makefile.

---

## Pre-flight (Process / Hygiene)

### Task 0: Work in an isolated branch/worktree

**Files:** none

**Step 1: Create a worktree and feature branch**
- Use superpowers:using-git-worktrees
- Branch name suggestion: `feat/phase-2-persistence`

**Step 2: Verify clean baseline**
Run:
- `uv sync`
- `make format`
- `make lint`
- `uv run pytest backend/tests -v`
Expected: all pass

**Step 3: Commit cadence**
- Commit after each small slice (schema, storage helper, db helper, CLI wiring)

**Step 4: Progress tracking cadence**
- After every task, update the Phase 2 checklist in `PROGRESS.md` and include that change in the same commit.
- Update `README.md` only when a task introduces/changes user-facing setup or commands.

---

## Schema + Makefile-driven manual init

### Task 1: Define the initial SQLite schema (master schema file)

**Files:**
- Create: `backend/sql/schema.sql`

**Design (tables):**
- `images` (one row per stored image; no original/local path stored)
- `detections` (one row per detection run, references image, stores model + raw JSON)
- `books` (one row per detected book, references detection)

**Step 1: Write the schema file**
Create `backend/sql/schema.sql`:

```sql
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS images (
  id INTEGER PRIMARY KEY,
  stored_path TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS detections (
  id INTEGER PRIMARY KEY,
  image_id INTEGER NOT NULL,
  model TEXT NOT NULL,
  raw_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (image_id) REFERENCES images(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS books (
  id INTEGER PRIMARY KEY,
  detection_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (detection_id) REFERENCES detections(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_detections_image_id ON detections(image_id);
CREATE INDEX IF NOT EXISTS idx_books_detection_id ON books(detection_id);
```

**Step 2: Add a focused unit test for schema validity**
- We can’t rely on `sqlite3` CLI in tests.
- The test will `sqlite3.connect(tmp.db)` and `executescript(schema_sql)` and then verify tables exist.

Create: `backend/tests/test_schema_sql.py` (failing first)
- Read the schema file via `Path("backend/sql/schema.sql").read_text()`
- `conn.executescript(schema)`
- Query `sqlite_master` to assert tables exist: `images`, `detections`, `books`

Example failing test:

```python
import sqlite3
from pathlib import Path


def test_schema_sql_creates_tables(tmp_path):
    db_path = tmp_path / "test.db"
    conn = sqlite3.connect(db_path)
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    conn.executescript(schema)

    rows = conn.execute(
        "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
    ).fetchall()
    names = {r[0] for r in rows}
    assert {"images", "detections", "books"}.issubset(names)
```

**Step 3: Run the test (RED then GREEN)**
Run:
- `uv run pytest backend/tests/test_schema_sql.py -v`
Expected: initially FAIL until schema file exists and is correct, then PASS.

**Step 4: Commit**
Run:
- `git add backend/sql/schema.sql backend/tests/test_schema_sql.py`
- `git commit -m "feat: add sqlite schema for detections and books"`


### Task 2: Add Makefile target for manual DB initialization

**Files:**
- Modify: `Makefile`
- Modify: `.gitignore`

**Step 1: Write failing test for “DB required” behavior (CLI)**
We want the CLI to error before hitting the LLM if the DB isn’t initialized.
- Add a CLI test that runs CLI with `CHROLLO_DB_PATH` pointing to a new temp db file (no schema)
- Expect: exit code 1 and a message instructing to run `make db-init`

Create/extend: `backend/tests/test_cli.py` with a new test:
- Use `subprocess.run(["uv", "run", "python", "-m", "backend.cli", ...])` (keep consistent with Phase 1)
- Provide env overrides: `CHROLLO_DB_PATH`, `CHROLLO_UPLOADS_DIR`

**Step 2: Implement Makefile target**
Add a `db-init` target that:
- creates `data/` if missing
- creates/initializes DB by piping schema into `sqlite3`
- creates uploads directory `data/uploads`

Command shape:
- `mkdir -p data data/uploads`
- `sqlite3 data/library.db < backend/sql/schema.sql`

**Step 3: Ignore runtime artifacts**
Update `.gitignore` to avoid committing local DB/images:
- `data/library.db`
- `data/uploads/`

**Step 4: Run formatting/lint/tests**
Run:
- `make format`
- `make lint`
- `uv run pytest backend/tests -v`

**Step 5: Commit**
Run:
- `git add Makefile .gitignore backend/tests/test_cli.py`
- `git commit -m "chore: add make db-init and ignore local data artifacts"`

---

## Persistence + storage helpers (raw sqlite3 + file copy)

### Task 3: Add configuration helpers (paths)

**Files:**
- Create: `backend/app/config.py`
- Test: `backend/tests/test_config.py`

**Behavior:**
- Default DB: `data/library.db`
- Default uploads dir: `data/uploads`
- Allow override via env:
  - `CHROLLO_DB_PATH`
  - `CHROLLO_UPLOADS_DIR`

**Step 1: Write failing tests**
Example:

```python
import os

from backend.app.config import get_db_path, get_uploads_dir


def test_defaults(monkeypatch):
    monkeypatch.delenv("CHROLLO_DB_PATH", raising=False)
    monkeypatch.delenv("CHROLLO_UPLOADS_DIR", raising=False)
    assert get_db_path() == "data/library.db"
    assert get_uploads_dir() == "data/uploads"
```

**Step 2: Implement minimal config module**
Keep it dead simple: string returns only.

**Step 3: Verify tests pass**
Run:
- `uv run pytest backend/tests/test_config.py -v`

**Step 4: Commit**
- `git add backend/app/config.py backend/tests/test_config.py`
- `git commit -m "feat: add config defaults for db and uploads paths"`


### Task 4: Add storage helper to copy images into `data/uploads/`

**Files:**
- Create: `backend/app/services/storage.py`
- Test: `backend/tests/test_storage_service.py`

**Behavior:**
- Copy the source image into uploads dir.
- Generate a unique filename (UUID).
- Preserve extension if present.
- Return the stored path string (e.g. `data/uploads/<uuid>.jpg`).
- Do not write anything until detection succeeded (so this helper is called only after detection).

**Step 1: Write failing test**
Example:

```python
from pathlib import Path

from backend.app.services.storage import copy_image_to_uploads


def test_copy_image_to_uploads(tmp_path):
    uploads = tmp_path / "uploads"
    src = tmp_path / "img.jpg"
    src.write_bytes(b"abc123")

    stored_path = copy_image_to_uploads(str(src), str(uploads))

    dest = Path(stored_path)
    assert dest.exists()
    assert dest.read_bytes() == b"abc123"
    assert "uploads" in str(dest)
```

**Step 2: Implement minimal copy helper**
- `Path(uploads_dir).mkdir(parents=True, exist_ok=True)`
- `uuid.uuid4().hex + ext`
- `shutil.copy2(src, dest)`
- Return `str(dest)`

**Step 3: Run test**
Run:
- `uv run pytest backend/tests/test_storage_service.py -v`

**Step 4: Commit**
- `git add backend/app/services/storage.py backend/tests/test_storage_service.py`
- `git commit -m "feat: add local uploads storage helper"`


### Task 5: Add raw SQLite database helper functions

**Files:**
- Create: `backend/app/database.py`
- Test: `backend/tests/test_database.py`

**Behavior:**
- Provide `connect(db_path) -> sqlite3.Connection` with sensible pragmas (`foreign_keys=ON`)
- Provide a `db_has_required_tables(conn) -> bool` check (images/detections/books)
- Provide insert functions:
  - `insert_image(conn, stored_path) -> image_id`
  - `insert_detection(conn, image_id, model, raw_json) -> detection_id`
  - `insert_books(conn, detection_id, books: list[Book]) -> None`

**Step 1: Write failing tests**
Test shape:
- Create temp db
- `executescript(schema_sql)`
- Call insert functions
- Query counts and verify rows

Example core assertions:
- `SELECT COUNT(*) FROM images` == 1
- `SELECT COUNT(*) FROM detections` == 1
- `SELECT COUNT(*) FROM books` == N

**Step 2: Implement minimal database module**
- Use positional parameters `?` everywhere (no string formatting)
- Use `with conn:` transactions at the orchestration layer (next task), not inside low-level insert methods (keep them simple)

**Step 3: Run tests**
Run:
- `uv run pytest backend/tests/test_database.py -v`

**Step 4: Commit**
- `git add backend/app/database.py backend/tests/test_database.py`
- `git commit -m "feat: add raw sqlite helpers for persistence"`


### Task 6: Add orchestration function to persist a successful detection (single transaction)

**Files:**
- Create: `backend/app/services/persistence.py`
- Test: `backend/tests/test_persistence_service.py`

**Behavior:**
- API: `persist_detection_success(original_image_path, model, raw_json, result) -> None`
- Steps inside a transaction:
  1. Copy image into uploads dir (using config for default)
  2. Insert `images` row
  3. Insert `detections` row
  4. Insert `books` rows

Note: even though image copy happens before DB insert, it only runs after detection success (per your “persist only on success” requirement). If DB insert fails mid-way, we should raise (and accept leftover copied file as acceptable for Phase 2; cleanup can be Phase 4/5 if needed).

**Step 1: Write failing integration-ish test**
- Setup tmp db + schema
- Set env `CHROLLO_DB_PATH` and `CHROLLO_UPLOADS_DIR`
- Call `persist_detection_success(...)` with a fake source image and a simple `DetectionResult`
- Verify:
  - dest file exists under uploads dir
  - db rows exist across all three tables

**Step 2: Implement minimal persistence service**
- Use `sqlite3.connect(get_db_path())`
- Validate schema exists early:
  - if missing, raise a custom exception with message “DB not initialized; run make db-init”
- Use `with conn:` for transaction

**Step 3: Run test**
Run:
- `uv run pytest backend/tests/test_persistence_service.py -v`

**Step 4: Commit**
- `git add backend/app/services/persistence.py backend/tests/test_persistence_service.py`
- `git commit -m "feat: persist successful detections to sqlite with image copy"`

---

## LLM service returns raw JSON (provenance)

### Task 7: Change the detection API to return raw JSON

**Files:**
- Modify: `backend/app/services/detection.py`
- Test: `backend/tests/test_detection_service.py`

**Behavior:**
- Change `detect_books(...)` to return `tuple[DetectionResult, str]` where the second value is the raw JSON string returned by the model.
- Update all call sites to use the new signature.
- No backward compatibility layer (this is early-stage and we prefer keeping the API simple).

**Step 1: Write failing test**
- Update existing mocked LiteLLM test to call `detect_books(...)` and unpack `(result, raw_json)`.
- Assert:
  - parsed result has expected book
  - raw json equals the mocked content string

**Step 2: Implement minimal change**
- Update `detect_books(...)` to return both the parsed `DetectionResult` and the raw JSON string.

**Step 3: Run tests**
Run:
- `uv run pytest backend/tests/test_detection_service.py -v`

**Step 4: Commit (include PROGRESS.md update)**
- `git add backend/app/services/detection.py backend/tests/test_detection_service.py PROGRESS.md`
- `git commit -m "feat: return raw json from detection"`

---

## Wire into CLI (no output change)

### Task 8: Update CLI to require initialized DB and persist on success

**Files:**
- Modify: `backend/cli.py`
- Test: `backend/tests/test_cli.py`

**Behavior:**
- Before calling LLM:
  - check DB exists + has required tables
  - if not, print a clear message and exit 1 (and do not run LLM)
- On success:
  - call `detect_books(...)` and unpack `(result, raw_json)`
  - call persistence service to store results
  - print same output as Phase 1: titles/authors only

**Step 1: Write failing CLI test for success path persistence**
- Use env overrides so we don’t touch real `data/`:
  - `CHROLLO_DB_PATH = tmp_path / "library.db"`
  - `CHROLLO_UPLOADS_DIR = tmp_path / "uploads"`
- In the test:
  - create db and schema with `sqlite3` + `executescript(schema)`
  - patch the detection call so it returns deterministic data without any external API calls
  - run CLI via subprocess
  - verify stdout contains the book lines
  - verify DB has rows written

**Step 2: Implement CLI wiring**
- Minimal new imports:
  - `from backend.app.services.detection import detect_books`
  - `from backend.app.services.persistence import persist_detection_success`
  - `from backend.app.config import get_db_path` (or the persistence service handles it)
- Keep CLI printing unchanged.

**Step 3: Run CLI tests**
Run:
- `uv run pytest backend/tests/test_cli.py -v`

**Step 4: Commit**
- `git add backend/cli.py backend/tests/test_cli.py`
- `git commit -m "feat: persist cli detections to sqlite db"`

---

## Docs + Progress tracking

### Task 9: Finalize docs and add a full Phase 2 progress log

**Files:**
- Modify: `README.md` (only if needed)
- Modify: `PROGRESS.md`

**Ongoing rule (for Tasks 1-8):**
- After each task, update the Phase 2 checklist in `PROGRESS.md` and include it in the same commit.
- Skip `README.md` updates unless the task changes user-facing setup or commands.

**Step 1: Update README (if needed)**
If Phase 2 introduced new setup steps/commands (likely: `make db-init`), document them.

**Step 2: Update PROGRESS.md with a detailed Phase 2 log**
- Add a dated section describing the major Phase 2 milestones (schema, db-init, persistence wiring).

**Step 3: Run format/lint/tests**
- `make format`
- `make lint`
- `uv run pytest backend/tests -v`

**Step 4: Commit**
- `git add PROGRESS.md README.md`
- `git commit -m "docs: finalize phase 2 docs and progress log"`

---

## Final verification (no claims without evidence)

### Task 10: Full verification pass

**Files:** none

Run:
- `make format`
- `make lint`
- `uv run pytest backend/tests -v`

Expected:
- format/lint clean
- all tests pass

Optionally smoke test manually (local dev):
- `make db-init`
- `uv run python -m backend.cli test-images/<some-image>`
Expected: prints detected books; DB file updated; new image copy appears under `data/uploads/`

---

## Notes / Explicit Non-Goals (YAGNI)

- No migrations system, no auto-creating schema at runtime.
- No “retry detection”, no “list records” CLI commands.
- No dedupe by hash, no cleanup of copied files on DB failure (acceptable for Phase 2).
