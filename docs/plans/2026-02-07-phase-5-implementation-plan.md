# Phase 5 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Deliver multi-user authentication (email verification required before first login), strict metadata + enrichment flow updates, UI view switching, assistant tooling expansion, and follow-on rate limiting/observability.

**Architecture:** Add user/session/token tables in SQLite with a clean schema reset, secure password hashing with Argon2 + per-user salt + pepper (pepper in `.env`), and auth-gated APIs. Persist user-scoped drafts/conversations in per-user directories, enrich books asynchronously after scans, and fetch covers post-save. Serve cover images via static mounts so the frontend can build direct URLs. Update the frontend to include an auth gate, view selector tabs, and icon/list library modes.

**Tech Stack:** FastAPI, SQLite (raw SQL), Pydantic, React + Vite + TypeScript, Tailwind CSS, httpx, Argon2 (argon2-cffi).

---

## Process Requirements (apply to every task below)
- After each task, update `PROGRESS.md` with a dated log entry (IST, newest first) and update the checklist in `docs/plans/2026-01-23-library-organizer-roadmap.md`.
- Commit after every task (or subtask for larger tasks like multi-user), using explicit `git add <paths>` (never `git add -A`).

---

### Task 0: Create a dedicated worktree

**Files:**
- Modify (if needed): `.gitignore`

**Step 1: Check for existing worktree directory**

Run: `ls -d .worktrees 2>/dev/null`
Expected: either a path or empty

Run: `ls -d worktrees 2>/dev/null`
Expected: either a path or empty

**Step 2: Verify worktree directory is ignored (if project-local)**

Run: `git check-ignore -q .worktrees` (or `worktrees`)
Expected: exit code 0

If not ignored:
- Add `.worktrees/` to `.gitignore`.
- Commit: `git add .gitignore && git commit -m "chore: ignore worktrees directory"`

**Step 3: Create the worktree**

Run: `git worktree add .worktrees/phase-5 -b phase-5`

**Step 4: Install deps & verify clean baseline**

Run: `make install`
Run: `make check`
Expected: all checks pass (if not, stop and ask before proceeding).

**Step 5: Migrate frontend tooling from npm/npx to Bun**

- Convert every frontend `npm`/`npx` command (install/test/dev/build/type-check) to the equivalent `bun` command. Update `package.json` scripts, then replace runner references in `Makefile`, README, and `AGENTS.md` so Bun is the documented default.
- Run `bun install`, `bun run lint`, `bun run test`, `bun run dev`, etc., to confirm functionality. Remove `package-lock.json`, `npm-shrinkwrap.json`, `node_modules`, and any npm-specific caches that are no longer required.
- Document the cleanup (deleted lockfiles/folders) and the new Bun workflow before committing.

**Step 6: Update PROGRESS + roadmap checklist, then commit**

Run: `git add PROGRESS.md docs/plans/2026-01-23/library-organizer-roadmap.md`
Commit: `git commit -m "docs: note phase 5 worktree setup"`

---

### Task 1: Add multi-user tables + user_id columns (schema + db layer)

**Files:**
- Modify: `backend/sql/schema.sql`
- Modify: `backend/app/database.py`
- Modify: `backend/tests/test_schema_sql.py`
- Modify: `backend/tests/test_database.py`

**Step 1: Write failing schema tests**

Add/extend tests to assert new tables exist and user_id columns are present.

Example test additions (use in existing tests):

```python
def test_schema_sql_creates_user_tables(tmp_path):
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    db_path = tmp_path / "db.sqlite"
    conn = sqlite3.connect(db_path)
    conn.executescript(schema)
    cursor = conn.execute("SELECT name FROM sqlite_master WHERE type='table'")
    names = {row[0] for row in cursor.fetchall()}
    assert {"users", "sessions", "email_verification_tokens", "password_reset_tokens"}.issubset(names)
```

**Step 2: Run the test to confirm failure**

Run: `uv run pytest backend/tests/test_schema_sql.py -v`
Expected: FAIL with missing tables

**Step 3: Update schema.sql (users + tokens + user_id columns)**

Add tables (example SQL):

```sql
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  is_verified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL,
  session_token TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS email_verification_tokens (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
```

Recreate the existing tables with `user_id` columns included from the start (no ALTER statements). Include indexes for user_id lookups:

```sql
CREATE INDEX IF NOT EXISTS idx_images_user_id ON images(user_id);
CREATE INDEX IF NOT EXISTS idx_detections_user_id ON detections(user_id);
CREATE INDEX IF NOT EXISTS idx_books_user_id ON books(user_id);
```

**Step 4: Update REQUIRED_TABLES and DB inserts**

In `backend/app/database.py`, extend:

```python
REQUIRED_TABLES = frozenset({
    "users",
    "sessions",
    "email_verification_tokens",
    "password_reset_tokens",
    "images",
    "detections",
    "books",
})
```

Update insert helpers to accept `user_id` and persist it:

```python
def insert_image(conn: sqlite3.Connection, stored_path: str, user_id: int) -> int:
    cursor = conn.execute(
        "INSERT INTO images (stored_path, user_id) VALUES (?, ?)",
        (stored_path, user_id),
    )
    return cursor.lastrowid
```

(Repeat for `insert_detection` and `insert_books`, adding `user_id`.)

**Step 5: Run schema + database tests**

Run: `uv run pytest backend/tests/test_schema_sql.py backend/tests/test_database.py -v`
Expected: PASS

**Step 6: Update PROGRESS + roadmap checklist, then commit**

Run: `git add backend/sql/schema.sql backend/app/database.py backend/tests/test_schema_sql.py backend/tests/test_database.py PROGRESS.md docs/plans/2026-01-23-library-organizer-roadmap.md`
Commit: `git commit -m "feat: add user tables and user_id columns"`

---

### Task 2: Auth configuration + Argon2 hashing helpers

**Files:**
- Modify: `backend/app/config.py`
- Create: `backend/app/services/auth.py`
- Test: `backend/tests/test_auth_service.py`
- Modify: `pyproject.toml`

**Step 1: Add failing auth tests for hashing/verification**

```python
def test_hash_and_verify_password():
    hashed = hash_password("correct-horse-battery-staple")
    assert verify_password("correct-horse-battery-staple", hashed)
    assert not verify_password("wrong-password", hashed)
```

**Step 2: Run the test to confirm failure**

Run: `uv run pytest backend/tests/test_auth_service.py -v`
Expected: FAIL (missing module)

**Step 3: Add config values**

In `backend/app/config.py`:

```python
DEFAULT_PASSWORD_PEPPER = ""
DEFAULT_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7
DEFAULT_VERIFICATION_TTL_SECONDS = 60 * 60 * 24
DEFAULT_RESET_TTL_SECONDS = 60 * 30

def get_password_pepper() -> str:
    return os.environ.get("CHROLLO_PASSWORD_PEPPER", DEFAULT_PASSWORD_PEPPER)

def get_session_ttl_seconds() -> int:
    ...
```

All TTLs should be configurable via environment variables so deployment can change them without code updates. Keep defaults as above.
Email links should use a frontend base URL from environment configuration (configurable via env).

**Step 4: Implement Argon2 helpers**

Create `backend/app/services/auth.py`:

```python
from __future__ import annotations

import secrets
from argon2 import PasswordHasher

from backend.app import config

_hasher = PasswordHasher()

def _pepper() -> str:
    return config.get_password_pepper()

def hash_password(password: str, *, salt: str) -> str:
    return _hasher.hash(f"{password}{salt}{_pepper()}")

def verify_password(password: str, hashed: str, *, salt: str) -> bool:
    try:
        return _hasher.verify(hashed, f"{password}{salt}{_pepper()}")
    except Exception:
        return False

def generate_token() -> str:
    return secrets.token_urlsafe(32)

def generate_salt() -> str:
    return secrets.token_urlsafe(16)
```

**Step 5: Add dependency + re-run tests**

Add `argon2-cffi` to `pyproject.toml` dependencies.

Run: `uv sync`
Run: `uv run pytest backend/tests/test_auth_service.py -v`
Expected: PASS

**Step 6: Update PROGRESS + roadmap checklist, then commit**

Run: `git add backend/app/config.py backend/app/services/auth.py backend/tests/test_auth_service.py pyproject.toml PROGRESS.md docs/plans/2026-01-23-library-organizer-roadmap.md`
Commit: `git commit -m "feat: add argon2 password helpers"`

---

### Task 3: Authentication data access layer (users, sessions, tokens)

**Files:**
- Modify: `backend/app/database.py`
- Create: `backend/app/services/users.py`
- Create: `backend/tests/test_users_service.py`

**Step 1: Write failing tests for user creation + session lifecycle**

```python
def test_create_user_and_session(db_conn):
    user_id = create_user(db_conn, email="a@example.com", password_hash="hash")
    session = create_session(db_conn, user_id=user_id)
    assert session.user_id == user_id
```

**Step 2: Run tests to confirm failure**

Run: `uv run pytest backend/tests/test_users_service.py -v`
Expected: FAIL

**Step 3: Implement data access helpers**

Add helpers in `backend/app/services/users.py` (examples):

```python
@dataclass(frozen=True)
class Session:
    user_id: int
    token: str
    expires_at: str

def create_user(conn, *, email: str, password_hash: str) -> int:
    cursor = conn.execute(
        "INSERT INTO users (email, password_hash) VALUES (?, ?)",
        (email, password_hash),
    )
    return cursor.lastrowid

def create_session(conn, *, user_id: int, token: str, expires_at: str) -> Session:
    conn.execute(
        "INSERT INTO sessions (user_id, session_token, expires_at) VALUES (?, ?, ?)",
        (user_id, token, expires_at),
    )
    return Session(user_id=user_id, token=token, expires_at=expires_at)
```

Add lookup helpers for user by email, session by token, verify/reset tokens, and a delete_session function.

Session limits:
- Allow multiple concurrent sessions per user, but cap at 4 active sessions.
- If cap is hit, do not create a session; return 409 with a message about maximum concurrent logins and prompt to revoke the oldest session to continue.

Email uniqueness rules:
- Treat emails as case-insensitive for uniqueness.
- Strip `+tag` suffixes (e.g., `a+b@c.com` should be treated as `a@c.com`) when checking for uniqueness.
- Normalize on write and store the normalized email for enforcing uniqueness.
- Store only the normalized email (no separate raw email column).

ISBN normalization:
- Strip spaces and hyphens and uppercase any trailing `X` before storing.
- Apply normalization at the DB write boundary only.

**Step 4: Re-run tests**

Run: `uv run pytest backend/tests/test_users_service.py -v`
Expected: PASS

**Step 5: Update PROGRESS + roadmap checklist, then commit**

Run: `git add backend/app/database.py backend/app/services/users.py backend/tests/test_users_service.py PROGRESS.md docs/plans/2026-01-23-library-organizer-roadmap.md`
Commit: `git commit -m "feat: add auth data access helpers"`

---

### Task 4: Auth API endpoints + schemas

**Files:**
- Modify: `backend/app/schemas.py`
- Modify: `backend/app/main.py`
- Test: `backend/tests/test_api.py`

**Step 1: Add failing API tests (signup/login/verify/reset)**

```python
def test_signup_requires_verification(client):
    response = client.post("/api/auth/signup", json={"email": "a@b.com", "password": "pw"})
    assert response.status_code == 200
    assert response.json()["status"] == "pending_verification"
```

**Step 2: Run tests to confirm failure**

Run: `uv run pytest backend/tests/test_api.py -v`
Expected: FAIL

**Step 3: Add request/response schemas**

In `backend/app/schemas.py`:

```python
class SignupRequest(BaseModel):
    email: str
    password: str

class LoginRequest(BaseModel):
    email: str
    password: str

class AuthStatusResponse(BaseModel):
    status: str
```

**Step 4: Implement endpoints**

In `backend/app/main.py`, add:

- `POST /api/auth/signup`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `POST /api/auth/sessions/revoke-oldest`
- `POST /api/auth/verify`
- `POST /api/auth/password-reset`
- `POST /api/auth/password-reset/confirm`
- `POST /api/auth/password-change`

Password reset flow:
- Unauthenticated users can request a password reset.
- Email contains a link that redirects to a frontend password reset screen.
- User enters new password + confirmation on that screen.
- Only then update the stored password hash in the DB.

Password change flow:
- Requires existing session.
- Require current password and new password + confirmation.
- Verify current password hash before updating.
- Keep other sessions valid after password change.

Each endpoint should:
- hash passwords with Argon2 + pepper
- create verification/reset tokens stored as token hashes
- require email verification before first login (unverified accounts should not receive a session)
- set an HttpOnly session cookie on login
- set `SameSite=Lax` and `Secure` only when HTTPS/production
- Use generic responses to avoid account enumeration (e.g., login returns "invalid credentials" without revealing email existence; reset requests always return a generic "check your email" message).
- Enforce password rules: minimum 8 characters, no complexity requirements.

Session revocation:
- When login fails with a 409 cap error, return a short-lived revoke token.
- Revoke token TTL: 15 minutes.
- The client calls `POST /api/auth/sessions/revoke-oldest` with that revoke token to revoke the oldest session, then retries login.

Token rules:
- Verification/reset tokens are single-use and deleted after successful verify/reset.
- Allow issuing a new token only if the previous token has expired.
- If a request arrives before expiry, return 429 with a gentle "check your email" message (also shown in UI).

Verification flow:
- Verification link opens a frontend screen.
- Frontend calls `/api/auth/verify`.
- Verify endpoint should return a response that lets the frontend show "successfully logged in" without forcing a manual login again (session should be established on verify).

Token transport:
- Email links should use query parameters (e.g., `/auth/verify?token=...`, `/auth/reset/confirm?token=...`).
- Frontend should POST the token in the request body, then immediately clear the URL via `history.replaceState`.

**Step 5: Run API tests**

Run: `uv run pytest backend/tests/test_api.py -v`
Expected: PASS

**Step 6: Update PROGRESS + roadmap checklist, then commit**

Run: `git add backend/app/schemas.py backend/app/main.py backend/tests/test_api.py PROGRESS.md docs/plans/2026-01-23-library-organizer-roadmap.md`
Commit: `git commit -m "feat: add auth endpoints"`

---

### Task 4b: Frontend auth screens (minimal)

**Files:**
- Modify: `frontend/src/App.tsx`
- Modify: `frontend/src/routes/...` (as needed)
- Create: `frontend/src/components/auth/SignupScreen.tsx`
- Create: `frontend/src/components/auth/LoginScreen.tsx`
- Create: `frontend/src/components/auth/VerifyScreen.tsx`
- Create: `frontend/src/components/auth/ResetRequestScreen.tsx`
- Create: `frontend/src/components/auth/ResetConfirmScreen.tsx`
- Modify: `frontend/src/App.test.tsx`

**Routes (proposed defaults):**
- `/auth/signup`
- `/auth/login`
- `/auth/verify`
- `/auth/reset`
- `/auth/reset/confirm`

**Additional UI:**
- Minimal change-password UI (placement TBD; dedicated screen likely later).

**Step 1: Add failing UI tests for auth flows**

```tsx
it('renders auth routes and submits basic forms', async () => {
  // minimal form interactions for signup/login/reset
})
```

**Step 2: Run tests to confirm failure**

Run: `make check`
Expected: FAIL

**Step 3: Implement minimal UI**

- Add basic forms for signup/login/reset request/reset confirm with validation for required fields.
- Verify screen calls `/api/auth/verify` and should set the session, then show "successfully logged in".
- Reset confirm screen requires new password + confirmation before calling `/api/auth/password-reset/confirm`.
- Add a minimal change-password form that calls `/api/auth/password-change` (location TBD).

**Step 4: Re-run tests**

Run: `make check`
Expected: PASS

**Step 5: Update PROGRESS + roadmap checklist, then commit**

Run: `git add frontend/src/App.tsx frontend/src/components/auth/SignupScreen.tsx frontend/src/components/auth/LoginScreen.tsx frontend/src/components/auth/VerifyScreen.tsx frontend/src/components/auth/ResetRequestScreen.tsx frontend/src/components/auth/ResetConfirmScreen.tsx frontend/src/App.test.tsx PROGRESS.md docs/plans/2026-01-23-library-organizer-roadmap.md`
Commit: `git commit -m "feat: add minimal auth screens"`

---

### Task 4c: Frontend auth screens (polish)

**Files:**
- Modify: `frontend/src/components/auth/SignupScreen.tsx`
- Modify: `frontend/src/components/auth/LoginScreen.tsx`
- Modify: `frontend/src/components/auth/VerifyScreen.tsx`
- Modify: `frontend/src/components/auth/ResetRequestScreen.tsx`
- Modify: `frontend/src/components/auth/ResetConfirmScreen.tsx`
- Modify: `frontend/src/App.test.tsx`

**Step 1: Add tests for polished UI states**

```tsx
it('shows loading, error, and success states on auth screens', async () => {
  // assert visual states and messaging
})
```

**Step 2: Run tests to confirm failure**

Run: `make check`
Expected: FAIL

**Step 3: Polish UI**

- Match overall app layout and visual language (fonts, spacing, colors, buttons) and use available design skills to elevate UI while preserving core styling.
- Add loading, error, and success states across screens.
- Ensure mobile responsiveness.

**Step 4: Re-run tests**

Run: `make check`
Expected: PASS

**Step 5: Update PROGRESS + roadmap checklist, then commit**

Run: `git add frontend/src/components/auth/SignupScreen.tsx frontend/src/components/auth/LoginScreen.tsx frontend/src/components/auth/VerifyScreen.tsx frontend/src/components/auth/ResetRequestScreen.tsx frontend/src/components/auth/ResetConfirmScreen.tsx frontend/src/App.test.tsx PROGRESS.md docs/plans/2026-01-23-library-organizer-roadmap.md`
Commit: `git commit -m "feat: polish auth screens"`

---

### Task 5: Require auth and scope all data by user

**Files:**
- Create: `backend/app/middleware/auth.py`
- Modify: `backend/app/main.py`
- Modify: `backend/app/services/persistence.py`
- Modify: `backend/app/services/library.py`
- Modify: `backend/app/services/drafts.py`
- Modify: `backend/app/services/conversations.py`
- Test: `backend/tests/test_api.py`

**Step 1: Add failing tests for auth-gated endpoints**

```python
def test_books_requires_auth(client):
    response = client.get("/api/books")
    assert response.status_code == 401
```

**Step 2: Run tests to confirm failure**

Run: `uv run pytest backend/tests/test_api.py -v`
Expected: FAIL

**Step 3: Implement auth dependency and enforce it**

Create `backend/app/middleware/auth.py` with a dependency and in-memory cache:

```python
def require_user(request: Request) -> AuthenticatedUser:
    token = request.cookies.get("chrollo_session")
    # 1-hour in-memory cache (token -> user_id, expires_at)
    ...
```

In `main.py`, apply `Depends(require_user)` to every user-owned endpoint (`/api/books`, `/api/assistant`, `/api/chat`, `/api/drafts/...`, `/api/conversations...`).

Session TTL:
- Use sliding expiration (extend session expiry on activity).
- Extend when remaining TTL is under 1 hour.
- Extend by the default session TTL duration.

**Step 4: Scope storage + queries by user_id**

- Add `user_id` arguments to `persist_detection_success`, `list_books`, `create_draft`, `load_draft`, `create_conversation`, and `list_conversations`.
- Store drafts/conversations under `data/users/<user_id>/drafts` and `data/users/<user_id>/conversations`.

**Step 5: Run tests**

Run: `uv run pytest backend/tests/test_api.py backend/tests/test_library_service.py -v`
Expected: PASS

**Step 6: Update PROGRESS + roadmap checklist, then commit**

Run: `git add backend/app/middleware/auth.py backend/app/main.py backend/app/services/persistence.py backend/app/services/library.py backend/app/services/drafts.py backend/app/services/conversations.py backend/tests/test_api.py backend/tests/test_library_service.py PROGRESS.md docs/plans/2026-01-23-library-organizer-roadmap.md`
Commit: `git commit -m "feat: enforce auth and user scoping"`

---

### Task 5b: Strict metadata rules + UI options [NEEDS DETAILS]

**Metadata keys (strict allowlist):**
- `reading_status: string`
  - Defaults: `reading`, `to read`, `read`, `abandoned`
  - Users can add custom values; UI should show defaults + custom values seen for that user.
- `tags: string[]`
- `genres: string[]` (defaults + allow custom values)
  - Defaults: `fiction`, `non-fiction`, `science fiction`, `fantasy`, `adventure`, `mystery`, `thriller`, `romance`, `historical`, `biography`, `self-help`, `business`, `philosophy`, `poetry`, `young adult`, `children`, `graphic novel`, `essay`, `memoir`, `horror`, `classic`

**Step 1: Define metadata validation + normalization rules**

- Only allow the keys above; strip unknown keys on write.
- Validate types strictly: `reading_status` string; `tags` and `genres` arrays of strings.
- Preserve empty lists as `[]` and omit missing keys if not provided.

**Step 2: Persist and surface custom values (per user)**

- Derive per-user custom `reading_status` and `genres` values from existing book metadata (no dedicated table).
- Include values from all books (no filtering by status).
- Ensure UI can fetch defaults + custom values for dropdowns.

**Step 3: Implement backend enforcement + UI support**

- Enforce metadata validation on save/update.
- Expose endpoints or embed allowed values in existing responses for the UI.
- Update UI forms to use dropdowns for `reading_status` and `genres`, and multi-value inputs for `tags`.

**Step 4: Tests**

- Add backend tests for metadata validation and unknown key stripping.
- Add frontend tests for dropdown options and submission payloads.

**Step 5: Update PROGRESS + roadmap checklist, then commit**

Run: `git add <paths> PROGRESS.md docs/plans/2026-01-23-library-organizer-roadmap.md`
Commit: `git commit -m "feat: enforce strict metadata"`

---

### Task 6: Verification flow + enrichment status messaging

**Files:**
- Modify: `backend/app/services/enrichment.py`
- Modify: `backend/app/services/drafts.py`
- Modify: `backend/app/services/assistant.py`
- Modify: `backend/app/main.py`
- Modify: `frontend/src/hooks/useAssistantSession.ts`
- Modify: `frontend/src/components/UnifiedChat.tsx`
- Test: `backend/tests/test_enrichment.py`
- Test: `frontend/src/App.test.tsx`

**Step 1: Add failing tests for verification flow**

Backend test example:

```python
def test_enrich_books_returns_changes():
    result = enrich_books([Book(title="A", author="B")])
    assert "changes" in result
```

Frontend test example:

```tsx
it('shows verification in-progress and completion messages', async () => {
  // mock /api/drafts/{id}/verify + /api/drafts/{id}/verify/status
})
```

**Step 2: Run tests to confirm failure**

Run: `uv run pytest backend/tests/test_enrichment.py -v`
Run: `make check`
Expected: FAIL

**Step 3: Add enrichment + verification endpoints**

- `POST /api/drafts/{draft_id}/verify` to enqueue verification.
- `GET /api/drafts/{draft_id}/verify` to read status + enriched book list + change summary.
- Do not persist diff details; only return a summary string and the enriched list.

Use FastAPI background tasks or in-process queue to avoid blocking the scan response.

**Step 4: Update assistant messaging**

- On scan completion, the frontend appends an assistant message: “Verifying details and fetching ISBNs…”
- When the verify endpoint returns “complete,” append a second assistant message with the diff summary and the “Review or Save?” prompt.

**Step 5: Re-run tests**

Run: `uv run pytest backend/tests/test_enrichment.py -v`
Run: `make check`
Expected: PASS

**Step 6: Update PROGRESS + roadmap checklist, then commit**

Run: `git add backend/app/services/enrichment.py backend/app/services/drafts.py backend/app/services/assistant.py backend/app/main.py backend/tests/test_enrichment.py frontend/src/hooks/useAssistantSession.ts frontend/src/components/UnifiedChat.tsx frontend/src/App.test.tsx PROGRESS.md docs/plans/2026-01-23-library-organizer-roadmap.md`
Commit: `git commit -m "feat: add verification flow messaging"`

---

### Task 7: Cover download pipeline (post-save only, static serving)

**Files:**
- Modify: `backend/app/services/enrichment.py`
- Modify: `backend/app/services/persistence.py`
- Modify: `backend/app/services/storage.py`
- Modify: `backend/app/config.py`
- Modify: `backend/app/main.py`
- Test: `backend/tests/test_cover_service.py`

**Step 1: Write failing tests for cover download and caching**

```python
def test_cover_fetch_skips_existing(tmp_path):
    existing = tmp_path / "9781234567890.jpg"
    existing.write_bytes(b"cached")
    assert fetch_cover("9781234567890", tmp_path) == str(existing)
```

**Step 2: Run test to confirm failure**

Run: `uv run pytest backend/tests/test_cover_service.py -v`
Expected: FAIL

**Step 3: Implement cover storage helpers**

In `storage.py` add:

```python
def cover_path(covers_dir: str, isbn: str) -> Path:
    return Path(covers_dir) / f"{isbn}.jpg"
```

In `enrichment.py`, add a `fetch_cover(isbn, covers_dir)` that checks for existing file, otherwise downloads it.
Use Open Library Covers API as the source.
If the cover request returns 404, store a JSON marker to avoid retries and expire the marker after 14 days.
Store the marker file alongside the `.jpg` in the same directory.

**Step 4: Trigger cover fetch after save**

- In `persist_detection_success`, after inserting books, enqueue cover downloads for books with ISBNs.
- Only run after save; skip when ISBN is missing.

**Step 5: Expose cover access via static mount (auth-gated)**

- Mount `StaticFiles` at `/covers` pointing to the covers directory and wrap it with the login middleware so unauthenticated users cannot fetch covers.
- Add a guard to block non-`.jpg` requests under `/covers` and return a placeholder image (status 200).
- Placeholder image should be bundled in the backend (static asset).
- Frontend should build URLs as `/covers/${isbn}.jpg` and fall back to a placeholder on 404.

**Step 6: Run tests**

Run: `uv run pytest backend/tests/test_cover_service.py -v`
Expected: PASS

**Step 7: Update PROGRESS + roadmap checklist, then commit**

Run: `git add backend/app/services/enrichment.py backend/app/services/persistence.py backend/app/services/storage.py backend/app/config.py backend/app/main.py backend/tests/test_cover_service.py PROGRESS.md docs/plans/2026-01-23-library-organizer-roadmap.md`
Commit: `git commit -m "feat: add cover download pipeline"`

---

### Task 8: UI view selector and library tiles

**Files:**
- Modify: `frontend/src/App.tsx`
- Modify: `frontend/src/components/Sidebar.tsx`
- Modify: `frontend/src/components/LibraryList.tsx`
- Create: `frontend/src/components/LibraryGrid.tsx`
- Modify: `frontend/src/App.test.tsx`

**Step 1: Write failing UI tests for view tabs**

```tsx
it('switches between unified/assistant/library panes', async () => {
  // click tabs and assert which panes are rendered
})
```

**Step 2: Run tests to confirm failure**

Run: `make check`
Expected: FAIL

**Step 3: Add view selector state + sidebar tabs**

- Introduce `viewMode` state in `App.tsx` (`'unified' | 'assistant' | 'library'`).
- Add tab buttons in `Sidebar.tsx` for the three modes and plumb `onViewChange`.

**Step 4: Add grid/list UI**

- Create `LibraryGrid.tsx` that renders cover tiles with placeholder images and metadata badges, using `/covers/${isbn}.jpg` when ISBN exists.
- Update `LibraryList.tsx` to handle list mode and filters/sorts stubs (wire to be fully implemented later).

**Step 5: Re-run tests**

Run: `make check`
Expected: PASS

**Step 6: Update PROGRESS + roadmap checklist, then commit**

Run: `git add frontend/src/App.tsx frontend/src/components/Sidebar.tsx frontend/src/components/LibraryList.tsx frontend/src/components/LibraryGrid.tsx frontend/src/App.test.tsx PROGRESS.md docs/plans/2026-01-23-library-organizer-roadmap.md`
Commit: `git commit -m "feat: add view selector and library grid"`

---

### Task 9: Assistant tool expansion (CRUD, duplicates, export)

**Files:**
- Modify: `backend/app/services/assistant.py`
- Modify: `backend/app/middleware/security.py`
- Modify: `backend/app/config.py`
- Create: `backend/app/services/tools.py`
- Test: `backend/tests/test_assistant_tools.py`

NOTE: Duplicates - abandoned. Export - deferred.

**Step 1: Write failing tests for tool dispatch + security allowlist**

```python
def test_assistant_tool_add_book():
    # ensure tool is allowed and executes
```

**Step 2: Run tests to confirm failure**

Run: `uv run pytest backend/tests/test_assistant_tools.py -v`
Expected: FAIL

**Step 3: Implement tool registry**

- Add CRUD, duplicate detection, and export functions in `backend/app/services/tools.py`, reusing the existing library service functions (avoid duplicating logic used by the frontend).
- Export should be JSON only.
- Export should include only library data (no tool logs or messages).
- Export payload schema to be finalized (details required); for now assume top-level `{ books: [...] }`.
- Export must be scoped to the logged-in user's library.
- ALL actions and APIs are strictly bounded to the logged-in user.
- Duplicate detection criteria (deterministic only): ISBN exact match OR title+author case-insensitive match. Fuzzy matching can be handled by the LLM outside of the tool.
- Append tool execution details to the per-conversation `tool_logs` so conversation files remain the authoritative log for now.
- CRUD tools should support partial updates (patch semantics) for book records.
- For patch semantics, only update fields that are explicitly present and non-null; ignore nulls.
- Exception: title cannot be set to null; author and isbn may be set to null (explicitly clears).
- For array metadata (`tags`, `genres`), patch updates should replace the full array when provided.
- Update `assistant.py` to call them based on tool name and capture logs.
- Update `config.get_allowed_tools()` defaults to include new tool names.

**Step 4: Re-run tests**

Run: `uv run pytest backend/tests/test_assistant_tools.py -v`
Expected: PASS

**Step 5: Update PROGRESS + roadmap checklist, then commit**

Run: `git add backend/app/services/assistant.py backend/app/middleware/security.py backend/app/config.py backend/app/services/tools.py backend/tests/test_assistant_tools.py PROGRESS.md docs/plans/2026-01-23-library-organizer-roadmap.md`
Commit: `git commit -m "feat: expand assistant tools"`

---

### Task 10: Resizable split view for unified view

**Files:**
- Modify: `frontend/src/App.tsx`
- Create: `frontend/src/components/SplitResizer.tsx`

**Step 1: Add split position state**

In `App.tsx`, add state for `splitPosition`:
- Default: 60% library / 40% chat
- Initialize from localStorage (`chrollo-split-position`)
- Bounds: library width between 30% and 70%

**Step 2: Create SplitResizer component**

Create `frontend/src/components/SplitResizer.tsx`:
- Renders a vertical bar (4px wide) between panes
- Shows two-headed arrow (↔) on hover
- Handles mouse drag events to update split position
- Enforces min/max bounds (30%-70%)

**Step 3: Modify App.tsx layout**

- Replace fixed `md:w-[34%]` with dynamic width from state
- Insert Resizer component between chat and library panes
- Only show resizer in unified view (`viewMode === 'unified'`)

**Step 4: Persist to localStorage**

- On drag end, save library width percentage to localStorage
- Load on app initialization

**Step 5: Tests + verification**

- Run `make check` to ensure all tests pass
- Verify drag resizer works smoothly within bounds
- Verify preference persists across page reloads
- Verify responsive behavior (hide resizer on mobile)

---

### Task 11: Library Edit Mode (inline editing, bulk operations, add/delete)

**Goal:** Allow users to edit books directly from library view without using the Assistant. Add inline editing, bulk operations (edit metadata, delete), and add new books.

**Files:**
- Modify: `backend/sql/schema.sql`
- Modify: `backend/app/services/library.py`
- Modify: `backend/app/services/tools.py`
- Modify: `backend/app/schemas.py`
- Modify: `backend/app/main.py`
- Modify: `frontend/src/api.ts`
- Modify: `frontend/src/App.tsx`
- Modify: `frontend/src/components/Sidebar.tsx`
- Create: `frontend/src/components/EditBookModal.tsx`
- Modify: `frontend/src/components/LibraryGrid.tsx`
- Modify: `frontend/src/components/LibraryList.tsx`
- Test: `backend/tests/test_library_service.py`
- Test: `backend/tests/test_api.py`
- Test: `frontend/src/App.test.tsx`

---

### Task 11.1: Database Schema - Soft Delete

**Step 1: Add soft delete column**

Add `deleted_at TEXT` column to books table in `backend/sql/schema.sql` (same type as `created_at`: `TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))` but nullable - no default).

**Step 2: Update list_books filter**

In `backend/app/services/library.py`, update `list_books()` to filter `WHERE deleted_at IS NULL`.

**Step 3: Update all queries**

In `backend/app/services/library.py`, ensure ALL queries that fetch books include `WHERE deleted_at IS NULL`:
- `list_books()`
- `get_book()` (if exists)
- `update_book()` (if exists)
- `delete_book()` (if exists)

**Step 4: Run tests**

Run: `uv run pytest backend/tests/test_library_service.py -v`
Expected: PASS (may need to update existing tests)

---

### Task 11.2: Backend - Update Book Function

**Step 1: Replace update_book_metadata**

In `backend/app/services/library.py`:
- Remove `update_book_metadata()` function
- Create new `update_book(book_id, title, author, isbn, notes, reading_status, tags, genres)` function
- Performs full update (all fields required)
- Returns updated Book object

**Step 2: Refactor tools to use update_book**

In `backend/app/services/tools.py`:
- Import `update_book` from library.py
- Remove duplicate `_update_books` logic
- Have tool call `update_book()` for each entry

**Step 3: Run tests**

Run: `uv run pytest backend/tests/test_library_service.py backend/tests/test_assistant_tools.py -v`
Expected: PASS

---

### Task 11.3: Backend - API Endpoints

**Step 1: Add request schemas**

In `backend/app/schemas.py`, add:
```python
class UpdateBookRequest(BaseModel):
    title: str
    author: str | None = None
    isbn: str | None = None
    notes: str | None = None
    reading_status: str | None = None
    tags: list[str] = []
    genres: list[str] = []

class BulkMetadataRequest(BaseModel):
    book_ids: list[int]
    add_tags: list[str] = []
    remove_tags: list[str] = []
    add_genres: list[str] = []
    remove_genres: list[str] = []
    set_status: str | None = None
```

**Step 2: Add DELETE endpoints**

In `backend/app/main.py`:
- `DELETE /api/books/{book_id}` - single soft delete
- `DELETE /api/books` - bulk soft delete (body: `{ "ids": [1,2,3] }`)

**Step 3: Add PUT endpoint**

- `PUT /api/books/{book_id}` - single full update

**Step 4: Add bulk metadata endpoint**

- `PATCH /api/books/bulk-metadata` - bulk metadata partial update

**Step 5: Add POST endpoint**

- `POST /api/books` - create new book

**Step 6: Run tests**

Run: `uv run pytest backend/tests/test_api.py -v`
Expected: PASS

---

### Task 11.4: Frontend - API Functions

**Step 1: Add API functions**

In `frontend/src/api.ts`, add:
```typescript
updateBook(bookId: number, updates: BookRow): Promise<BookRow>
deleteBook(bookId: number): Promise<void>
deleteBooks(bookIds: number[]): Promise<number>
updateBooksMetadata(bookIds: number[], operations: BulkMetadataOperations): Promise<BookRow[]>
createBook(book: BookRow): Promise<BookRow>
```

---

### Task 11.5: Frontend - Edit Mode State

**Step 1: Add edit mode state**

In `frontend/src/App.tsx`:
- Add `isLibraryEditing` state (boolean)
- Add `selectedBookIds` state (Set<number>)

---

### Task 11.6: Frontend - Library Header Controls

**Step 1: Add Edit toggle button**

In `frontend/src/components/Sidebar.tsx` or Library component:
- Add "Edit" toggle button (left of grid/list toggle)
- When editing: show "+ Add" button
- When items selected: show "Delete Selected" with count

---

### Task 11.7: Frontend - Inline Editing

**Step 1: Create EditBookModal**

Create `frontend/src/components/EditBookModal.tsx`:
- Modal form for adding new book
- Title (required), author, isbn, notes, status, tags, genres
- Validation: title mandatory

**Step 2: Update LibraryGrid**

In `frontend/src/components/LibraryGrid.tsx`:
- When edit mode on:
  - Show checkbox on each card for multi-select
  - Show trash icon on each card
  - Inline editing: input fields for title/author
  - Expandable section for notes
- Pass edit mode + selection props

**Step 3: Update LibraryList**

In `frontend/src/components/LibraryList.tsx`:
- Same as LibraryGrid

**Step 4: Add confirmations**

- Delete: show confirmation dialog before delete
- Cancel: show "Unsaved changes" dialog if modified

---

### Task 11.8: Tests + Verification

**Step 1: Backend tests**

Run: `uv run pytest backend/tests/test_library_service.py backend/tests/test_api.py -v`
Expected: PASS

**Step 2: Frontend tests**

Run: `make check` or `bun run test -- --run`
Expected: PASS

**Step 3: Manual verification**

- Test inline editing works
- Test bulk selection and delete
- Test add new book
- Test metadata bulk operations

---

### Task X: Rate limiting + observability (post-tooling) [NEEDS DETAILS]

**Files:**
- Create: `backend/app/middleware/rate_limit.py`
- Modify: `backend/app/main.py`
- Modify: `backend/app/services/assistant.py`
- Test: `backend/tests/test_rate_limit.py`

**Step 1: Add failing tests for rate limiting**

```python
def test_rate_limit_blocks_excess_requests(client):
    # hammer /api/assistant and expect 429
```

**Step 2: Run tests to confirm failure**

Run: `uv run pytest backend/tests/test_rate_limit.py -v`
Expected: FAIL

**Step 3: Implement middleware + basic logging**

- Add a simple in-memory per-user rate limiter (token bucket) in `rate_limit.py`.
- For auth endpoints, also apply an IP-based limiter; unauthenticated endpoints should be IP-limited.
- Emit structured logs for assistant requests + tool usage.
- Add span-like timings using `time.monotonic()` in `assistant.py`.

**Step 4: Re-run tests**

Run: `uv run pytest backend/tests/test_rate_limit.py -v`
Expected: PASS

**Step 5: Update PROGRESS + roadmap checklist, then commit**

Run: `git add backend/app/middleware/rate_limit.py backend/app/main.py backend/app/services/assistant.py backend/tests/test_rate_limit.py PROGRESS.md docs/plans/2026-01-23-library-organizer-roadmap.md`
Commit: `git commit -m "feat: add rate limiting and observability"`

---

### Task X: Real email delivery setup [NEEDS DETAILS]

**Files:**
- Modify: `backend/app/config.py`
- Modify: `backend/app/services/email.py`
- Modify: `backend/app/main.py`
- Test: `backend/tests/test_email_delivery.py`

**Step 1: Decide provider + API**

Pick a real email delivery provider (SMTP or API) with free tier.

**Step 2: Update configuration**

Add provider credentials and sender config to `.env` and `config.py`.

**Step 3: Implement delivery client**

Wire provider SDK/SMTP in `services/email.py` and integrate it into signup/password reset flows.

**Step 4: Add tests + dry-run support**

Add a provider-mockable interface so tests can assert outgoing email payloads without sending.

**Step 5: Update PROGRESS + roadmap checklist, then commit**

Run: `git add backend/app/config.py backend/app/services/email.py backend/app/main.py backend/tests/test_email_delivery.py PROGRESS.md docs/plans/2026-01-23-library-organizer-roadmap.md`
Commit: `git commit -m "feat: add real email delivery"`

---

Plan complete and saved to `docs/plans/2026-02-07-phase-5-implementation-plan.md`. Two execution options:

1. Subagent-Driven (this session) - I dispatch fresh subagent per task, review between tasks, fast iteration
2. Parallel Session (separate) - Open new session with executing-plans, batch execution with checkpoints

Which approach?
