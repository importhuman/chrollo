# Phase 3: Agentic Interface & Rough UI Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a minimal FastAPI + React “agentic” interface that lets a user chat with the system, attach an image to trigger book detection, optionally review/edit the detected books before persisting, and view the current persisted books list (DB GET).

**Architecture:**
- Backend: FastAPI exposes a small API over the existing detection + persistence services.
- Frontend: A basic React (Vite + TS + Tailwind) UI with a chat pane, an attachment button, a review panel for the latest detection, and a “Current Books” list driven by a DB-backed GET endpoint.
- Ports:
  - Backend API runs on `http://localhost:8000`.
  - Frontend dev server runs on `http://localhost:5173` (Vite default).
- CORS + Proxy strategy:
  - Preferred: configure Vite dev proxy `/api -> http://localhost:8000` so the browser doesn’t need CORS during local dev.
  - Still add a narrow backend CORS allowlist for `http://localhost:5173` so direct calls also work.
- Persistence: Phase 3 does **not** persist immediately after scanning. The backend creates a short-lived “draft” (image + raw JSON + parsed books stored on disk under `data/drafts/`). The user either:
  - reviews/edits and then persists, or
  - explicitly skips review and persists.
  This avoids adding DB update/edit endpoints for persisted rows in Phase 3.

**Tech Stack:** FastAPI, Pydantic, raw sqlite3 (existing), React + Vite + TypeScript + Tailwind, Vitest + Testing Library.

---

## Progress tracking rule (do not defer)

After *every* task below:
- Update `PROGRESS.md` in two places:
  - Roadmap checklist for Phase 3 (mark the corresponding task done)
  - Daily log entry (dated in IST) describing what changed
- Include the `PROGRESS.md` update in the same commit as the code for that task.

---

## Pre-flight (Process / Hygiene)

### Task 0: Work in an isolated branch/worktree + initialize Phase 3 progress

**Files:**
- Modify: `PROGRESS.md`

**Step 1: Create a worktree and feature branch**
- Use superpowers:using-git-worktrees
- Branch name suggestion: `feat/phase-3-agentic-ui`

**Step 2: Verify clean baseline**
Run:
- `uv sync`
- `make format`
- `make lint`
- `make test`
Expected: all pass

**Step 3: Initialize Phase 3 progress**
- Update `PROGRESS.md` current status to Phase 3.
- Add Phase 3 checklist items matching Tasks 1-13 in this plan.
- Add a new IST-dated log entry: “Phase 3 started; plan approved; worktree created”.

**Step 4: Commit**
```bash
git add PROGRESS.md
git commit -m "docs: start phase 3 progress"
```

---

## Backend: Detection “agentic” input

### Task 1: Allow dynamic user input in detection requests

**Files:**
- Modify: `backend/app/services/detection.py`
- Test: `backend/tests/test_detection_service.py`
- Modify: `backend/cli.py` (call signature)
- Modify: `PROGRESS.md`

**Why (roadmap alignment):** Phase 3 requires combining a System Prompt with dynamic user input + image attachments.

**Step 1: Write the failing test**
Update `backend/tests/test_detection_service.py` so the test calls:
- `detect_books(image_path, user_message="Please identify the books in this image.")`

Assert the mocked LiteLLM call receives the provided `user_message` in the `messages[1].content[0].text` field.

**Step 2: Run test to verify it fails**
Run: `uv run pytest backend/tests/test_detection_service.py -v`
Expected: FAIL due to signature mismatch / missing argument.

**Step 3: Write minimal implementation**
Change signature to:

```python
def detect_books(
    image_path: str,
    user_message: str,
    model: str = "gemini/gemini-3-flash-preview",
) -> tuple[DetectionResult, str]:
    ...
```

Use `user_message` for the text part of the user message.

**Step 4: Update CLI call site**
In `backend/cli.py`, pass the same string as before:
- `"Please identify the books in this image."`

**Step 5: Run tests to verify it passes**
Run:
- `uv run pytest backend/tests/test_detection_service.py -v`
- `uv run pytest backend/tests/test_cli.py -v`
Expected: PASS

**Step 6: Update `PROGRESS.md` (IST) and commit**
```bash
git add backend/app/services/detection.py backend/tests/test_detection_service.py backend/cli.py PROGRESS.md
git commit -m "feat: accept user message in detection requests"
```

---

## Backend: DB reads (Current Books)

### Task 2: Add DB read helper for “current books” list

**Files:**
- Modify: `backend/app/database.py`
- Test: `backend/tests/test_database.py`
- Modify: `PROGRESS.md`

**Step 1: Write the failing test**
Add a new test that:
- Creates a temp DB and applies `backend/sql/schema.sql`.
- Inserts an image + detection + 2 books.
- Calls a new function `list_books(conn)`.
- Asserts you get back 2 rows with expected titles/authors.

Example test (add to `backend/tests/test_database.py`):

```python
import sqlite3
from pathlib import Path

from backend.app.database import insert_books, insert_detection, insert_image, list_books
from backend.app.schemas import Book


def test_list_books_returns_inserted_rows(tmp_path):
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    conn = sqlite3.connect(db_path)
    conn.executescript(schema)

    image_id = insert_image(conn, "data/uploads/x.jpg")
    detection_id = insert_detection(conn, image_id, "model", "{}")
    insert_books(
        conn,
        detection_id,
        [Book(title="T1", author="A1"), Book(title="T2", author="A2")],
    )

    rows = list_books(conn)
    assert [(r["title"], r["author"]) for r in rows] == [("T1", "A1"), ("T2", "A2")]
```

**Step 2: Run test to verify it fails**
Run: `uv run pytest backend/tests/test_database.py -v`
Expected: FAIL because `list_books` does not exist.

**Step 3: Write minimal implementation**
Add to `backend/app/database.py`:
- `def list_books(conn: sqlite3.Connection) -> list[sqlite3.Row]:`
- Ensure `sqlite3.Row` access works.

Query:

```sql
SELECT id, detection_id, title, author, created_at
FROM books
ORDER BY id DESC;
```

**Step 4: Run test to verify it passes**
Run: `uv run pytest backend/tests/test_database.py -v`
Expected: PASS

**Step 5: Update `PROGRESS.md` (IST) and commit**
```bash
git add backend/app/database.py backend/tests/test_database.py PROGRESS.md
git commit -m "feat: add db query for listing books"
```

---

## Backend: Draft storage (review-before-persist)

### Task 3: Add draft service to hold scan results before persisting

**Files:**
- Create: `backend/app/services/drafts.py`
- Test: `backend/tests/test_drafts_service.py`
- Modify: `PROGRESS.md`

**Draft format (filesystem):**
- Directory: `data/drafts/` (created if missing; add to `.gitignore` because it’s user data)
- Files per draft id:
  - `data/drafts/<draft_id>.json` (metadata + books)
  - `data/drafts/<draft_id><ext>` (the uploaded image)

**Step 1: Write the failing test**
Create `backend/tests/test_drafts_service.py` that:
- Creates a temp drafts dir.
- Calls `create_draft(...)` with fake image bytes and a filename like `"shelf.jpg"`.
- Calls `load_draft(...)`.
- Asserts round-trip equality: model/raw_json/books and that image path exists.
- Calls `delete_draft(...)` and asserts files removed.

**Step 2: Run test to verify it fails**
Run: `uv run pytest backend/tests/test_drafts_service.py -v`
Expected: FAIL because module/functions do not exist.

**Step 3: Write minimal implementation**
In `backend/app/services/drafts.py`:

```python
from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from uuid import uuid4

from backend.app.schemas import Book


@dataclass(frozen=True)
class Draft:
    draft_id: str
    image_path: str
    model: str
    raw_json: str
    user_message: str
    books: list[Book]


def create_draft(
    *,
    drafts_dir: str,
    original_filename: str,
    image_bytes: bytes,
    model: str,
    raw_json: str,
    user_message: str,
    books: list[Book],
) -> Draft:
    ...


def load_draft(*, drafts_dir: str, draft_id: str) -> Draft:
    ...


def delete_draft(*, drafts_dir: str, draft_id: str) -> None:
    ...
```

Notes:
- Preserve extension from `original_filename` if present; default to `.jpg` if missing.
- Store JSON as a simple dict (no fancy serialization).

**Step 4: Run test to verify it passes**
Run: `uv run pytest backend/tests/test_drafts_service.py -v`
Expected: PASS

**Step 5: Update `PROGRESS.md` (IST) and commit**
```bash
git add backend/app/services/drafts.py backend/tests/test_drafts_service.py PROGRESS.md
git commit -m "feat: add draft storage for review-before-persist"
```

---

## Backend: Persistence service small tweak

### Task 4: Return `detection_id` from persistence service (for UI)

**Files:**
- Modify: `backend/app/services/persistence.py`
- Test: `backend/tests/test_persistence_service.py`
- Modify: `PROGRESS.md`

**Step 1: Write the failing test**
Update `backend/tests/test_persistence_service.py` to capture the return value:
- `detection_id = persist_detection_success(...)`
- Assert `detection_id` is an `int` and corresponds to a row in `detections`.

**Step 2: Run test to verify it fails**
Run: `uv run pytest backend/tests/test_persistence_service.py -v`
Expected: FAIL due to return type / missing return.

**Step 3: Write minimal implementation**
Change signature:
- From: `-> None`
- To: `-> int`

Implementation sketch:

```python
with connect(db_path) as conn:
    image_id = insert_image(conn, stored_path)
    detection_id = insert_detection(conn, image_id, model, raw_json)
    insert_books(conn, detection_id, result.books)
return detection_id
```

**Step 4: Run test to verify it passes**
Run: `uv run pytest backend/tests/test_persistence_service.py -v`
Expected: PASS

**Step 5: Update `PROGRESS.md` (IST) and commit**
```bash
git add backend/app/services/persistence.py backend/tests/test_persistence_service.py PROGRESS.md
git commit -m "feat: return detection id from persistence"
```

---

## Backend: FastAPI app + HTTP API

### Task 5: Add API schemas for scan drafts + persistence

**Files:**
- Modify: `backend/app/schemas.py`
- Test: `backend/tests/test_schemas.py`
- Modify: `PROGRESS.md`

**Models (minimum):**
- `DraftResponse`: `{ "draft_id": str, "books": [Book] }`
- `PersistDraftRequest`: `{ "books": [Book] }`
- `PersistDraftResponse`: `{ "detection_id": int }`

**Step 1: Write the failing tests**
Extend `backend/tests/test_schemas.py` with `.model_validate(...)` tests for these models.

**Step 2: Run test to verify it fails**
Run: `uv run pytest backend/tests/test_schemas.py -v`
Expected: FAIL because models do not exist.

**Step 3: Write minimal implementation**
Add to `backend/app/schemas.py`:

```python
class DraftResponse(BaseModel):
    draft_id: str
    books: list[Book]


class PersistDraftRequest(BaseModel):
    books: list[Book]


class PersistDraftResponse(BaseModel):
    detection_id: int
```

**Step 4: Run test to verify it passes**
Run: `uv run pytest backend/tests/test_schemas.py -v`
Expected: PASS

**Step 5: Update `PROGRESS.md` (IST) and commit**
```bash
git add backend/app/schemas.py backend/tests/test_schemas.py PROGRESS.md
git commit -m "feat: add api schemas for draft and persist"
```


### Task 6: Implement FastAPI endpoints (draft-first)

**Files:**
- Modify: `backend/app/main.py`
- Create: `backend/tests/test_api.py`
- Modify: `pyproject.toml` (only if needed)
- Modify: `PROGRESS.md`

**Endpoints (minimum):**
- `GET /api/books` -> returns `[{id, title, author, detection_id}]`
- `POST /api/chat` -> multipart:
  - field `message` (string; optional, can be empty)
  - field `image` (UploadFile; required)
  Behavior:
  - runs detection
  - creates a draft under `data/drafts/`
  - returns `DraftResponse` with `draft_id` + detected `books`
- `POST /api/drafts/{draft_id}/persist` -> JSON `PersistDraftRequest`
  Behavior:
  - loads the draft
  - persists using `persist_detection_success(draft.image_path, ...)` but with the **books from request** (edited or unedited)
  - deletes the draft files
  - returns `PersistDraftResponse` with `detection_id`

**Step 1: Write the failing API tests**
Create `backend/tests/test_api.py` using FastAPI TestClient.

Test cases:
1) `GET /api/books` returns `200` and JSON list.
2) `POST /api/chat` with fake jpg returns `draft_id` and mocked books.
   - Mock `backend.app.services.detection.detect_books` to return deterministic `(DetectionResult, raw_json)`.
   - Assert: no new rows in DB yet.
3) `POST /api/drafts/{draft_id}/persist` persists rows.
   - Call persist with edited books and then assert:
     - response returns `detection_id`
     - DB contains the edited book rows
     - `GET /api/books` includes those rows
     - draft files removed

Dependency note:
- FastAPI TestClient requires `httpx`. If missing, add `httpx` to `[dependency-groups].dev` in `pyproject.toml` in a dedicated small commit.

**Step 2: Run test to verify it fails**
Run: `uv run pytest backend/tests/test_api.py -v`
Expected: FAIL because endpoints do not exist.

**Step 3: Write minimal implementation**
Implement `backend/app/main.py`:
- `app = FastAPI()`
- Add CORS middleware allowing `http://localhost:5173`.
- Use `create_draft/load_draft/delete_draft`.
- Use existing `connect` and new `list_books`.

**Step 4: Run test to verify it passes**
Run: `uv run pytest backend/tests/test_api.py -v`
Expected: PASS

**Step 5: Update `PROGRESS.md` (IST) and commit**
```bash
git add backend/app/main.py backend/tests/test_api.py PROGRESS.md
# plus pyproject.toml if you added httpx
git commit -m "feat: add fastapi draft-first chat and books endpoints"
```


### Task 7: Add backend dev run command (docs-only)

**Files:**
- Modify: `README.md`
- Modify: `PROGRESS.md`

**Step 1: Write the docs change**
Add a short section:
- `uv run uvicorn backend.app.main:app --reload --port 8000`

**Step 2: Update `PROGRESS.md` (IST) and commit**
```bash
git add README.md PROGRESS.md
git commit -m "docs: document backend api dev run command"
```

---

## Frontend: React chat + review-before-persist + current books list (with TDD)

### Task 8: Bootstrap frontend app and test tooling (Vite + React + TS + Tailwind + Vitest)

**Files:**
- Create: `frontend/` (Vite scaffold)
- Create/Modify: `frontend/vite.config.ts`
- Create/Modify: `frontend/src/index.css`
- Create: `frontend/src/test/setup.ts`

**Step 1: Create the app**
Run:
- `npm create vite@latest frontend -- --template react-ts`

**Step 2: Add Tailwind**
Follow Tailwind + Vite instructions; ensure `frontend/src/index.css` includes Tailwind directives.

**Step 3: Add test deps**
Inside `frontend/` run:
- `npm install -D vitest jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event`

Create `frontend/src/test/setup.ts`:
- `import "@testing-library/jest-dom"`

Wire it in `frontend/vite.config.ts`:
- `test: { environment: "jsdom", setupFiles: ["src/test/setup.ts"] }`

**Step 4: Write a failing smoke test, then make it pass**
Create `frontend/src/App.test.tsx`:
- Render `<App />` and assert the page shows a recognizable heading / label.

Run inside `frontend/`:
- `npm run test`
Expected: PASS

**Step 5: Add dev proxy**
In `frontend/vite.config.ts`, proxy `/api` -> `http://localhost:8000`.

**Step 6: Update `PROGRESS.md` (IST) and commit**
```bash
git add frontend PROGRESS.md
git commit -m "feat: scaffold frontend with tailwind and tests"
```


### Task 9: Current Books list UI (DB GET) with tests

**Files:**
- Create: `frontend/src/api.ts`
- Modify: `frontend/src/App.tsx`
- Test: `frontend/src/App.test.tsx`
- Modify: `PROGRESS.md`

**Step 1: Write failing tests**
In `frontend/src/App.test.tsx`:
- Mock `global.fetch` to return a JSON array of books.
- Render `<App />`.
- Assert the titles/authors appear.

**Step 2: Run test to verify it fails**
Run inside `frontend/`: `npm run test`
Expected: FAIL (UI not implemented).

**Step 3: Write minimal implementation**
Create `frontend/src/api.ts`:
- `export async function fetchBooks(): Promise<BookRow[]> { ... }`

In `frontend/src/App.tsx`:
- Fetch on mount and render a simple list/table.
- Add loading + error states.

**Step 4: Run test to verify it passes**
Run inside `frontend/`: `npm run test`
Expected: PASS

**Step 5: Update `PROGRESS.md` (IST) and commit**
```bash
git add frontend/src/api.ts frontend/src/App.tsx frontend/src/App.test.tsx PROGRESS.md
git commit -m "feat: show current books list"
```


### Task 10: Chat UI + attachment scan (creates a draft) with tests

**Files:**
- Modify: `frontend/src/App.tsx`
- Test: `frontend/src/App.test.tsx`
- Modify: `PROGRESS.md`

**Step 1: Write failing tests**
Add a test that:
- Mocks `fetch` for `POST /api/chat` to return `{draft_id: "d1", books: [...]}`.
- Uses Testing Library + user-event to:
  - type into the message input
  - attach a fake `File`
  - click “Scan”
- Asserts the review panel opens and shows the returned books.

**Step 2: Run test to verify it fails**
Run inside `frontend/`: `npm run test`
Expected: FAIL.

**Step 3: Write minimal implementation**
In `frontend/src/App.tsx`:
- Chat state (`messages`)
- Text input + scan button
- File input (`accept="image/*"`)
- Call `POST /api/chat` via `FormData` and store `draft_id` + books as “pending draft”.

**Step 4: Run test to verify it passes**
Run inside `frontend/`: `npm run test`
Expected: PASS

**Step 5: Update `PROGRESS.md` (IST) and commit**
```bash
git add frontend/src/App.tsx frontend/src/App.test.tsx PROGRESS.md
git commit -m "feat: add chat scan flow with image attachment"
```


### Task 11: Review panel edits + persist draft with tests

**Files:**
- Modify: `frontend/src/App.tsx`
- Test: `frontend/src/App.test.tsx`
- Modify: `PROGRESS.md`

**Step 1: Write failing tests**
Add tests that:
- Start from an existing pending draft state.
- Edit a title/author input.
- Click `Persist`.
- Assert `fetch` called with `POST /api/drafts/d1/persist` and request JSON contains edited books.
- Mock a follow-up `GET /api/books` response and assert the current books list refreshes.

**Step 2: Run test to verify it fails**
Run inside `frontend/`: `npm run test`
Expected: FAIL.

**Step 3: Write minimal implementation**
In `frontend/src/App.tsx`:
- Review panel shown by default after scan.
- Editable inputs per detected book.
- Buttons:
  - `Persist` -> POST `/api/drafts/{draft_id}/persist` with `{books}`
  - `Skip review & persist` -> same call with original books
- On success: clear draft UI and refetch current books.

**Step 4: Run test to verify it passes**
Run inside `frontend/`: `npm run test`
Expected: PASS

**Step 5: Update `PROGRESS.md` (IST) and commit**
```bash
git add frontend/src/App.tsx frontend/src/App.test.tsx PROGRESS.md
git commit -m "feat: review before persist and save to db"
```

---

## Project-wide Makefile targets (frontend + backend)

### Task 12: Add frontend and unified Makefile targets

**Files:**
- Modify: `Makefile`
- Modify: `README.md`
- Modify: `PROGRESS.md`

**Goal:** Mirror the existing backend `install/lint/format/test` targets for the frontend, and add unified targets that run both sides.

**Target naming rules:**
- Keep existing targets working.
- Add explicit per-layer targets:
  - `backend-install`, `backend-lint`, `backend-format`, `backend-test`
  - `frontend-install`, `frontend-lint`, `frontend-format`, `frontend-test`
- Add unified targets:
  - `install` runs `backend-install` + `frontend-install`
  - `lint` runs `backend-lint` + `frontend-lint`
  - `format` runs `backend-format` + `frontend-format`
  - `test` runs `backend-test` + `frontend-test`

**Step 1: Update Makefile**
Implementation sketch:
- Backend targets should call existing uv/ruff/pytest commands.
- Frontend targets should run in `frontend/` using npm:
  - install: `npm install`
  - lint: (add later when ESLint exists; for Phase 3 define it as `npm run lint` and add the script when we scaffold)
  - format: (same idea: `npm run format`, implemented via prettier if/when added)
  - test: `npm run test`

Note: if we don’t introduce ESLint/Prettier in Phase 3, keep `frontend-lint`/`frontend-format` as placeholders that print a clear message and exit 0, or explicitly defer them. Prefer making them real if it’s cheap in the scaffold task.

**Step 2: Update README**
- Document the new `make install/lint/format/test` behavior as running both frontend and backend.
- Mention the per-layer targets for quicker iteration.

**Step 3: Update `PROGRESS.md` (IST) and commit**
```bash
git add Makefile README.md PROGRESS.md
git commit -m "chore: add frontend and unified make targets"
```


## Final verification (evidence before claims)

### Task 13: Full verification pass

**Files:**
- Modify: `PROGRESS.md`

**Step 1: Backend + frontend verification via Makefile**
Run:
- `make format`
- `make lint`
- `make test`

**Step 2: Frontend production build**
Run inside `frontend/`:
- `npm run build`

**Step 3: Manual smoke run**
- `make db-init`
- `uv run uvicorn backend.app.main:app --reload --port 8000`
- In another shell: `npm run dev` in `frontend/`
Expected:
- upload an image -> get review -> persist -> current books list shows new rows

**Step 4: Update `PROGRESS.md` (IST) and commit**
```bash
git add PROGRESS.md
git commit -m "docs: record phase 3 verification"
```

---

## Notes / Explicit Non-Goals (YAGNI)

- No auth/multi-user (Phase 5).
- No external enrichment/verification/status colors (Phase 4).
- No “edit persisted rows” UI or DB update endpoints in Phase 3; review happens before persist.
- No advanced library browsing/filtering; only “current books list” (simple GET).
- No long-lived chat session persistence; draft files are short-lived and can be cleaned up manually if needed.
