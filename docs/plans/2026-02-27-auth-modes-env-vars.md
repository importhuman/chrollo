# Auth Modes + Env Var Cleanup Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add configurable auth modes (including local-first no-auth) and remove the `CHROLLO_` prefix from all environment variables, then update the README to reflect the new behavior.

**Architecture:** Backend becomes the source of truth for auth mode via a small config endpoint; frontend fetches it on startup and hides auth routes when disabled. Auth logic stays intact but is gated by the mode, and a local dummy user/session is bootstrapped in no-auth mode.

**Tech Stack:** FastAPI, Pydantic, SQLite, React, Vite, Vitest, Tailwind.

---

## Proposed env var mapping (hard switch)

Replace all `CHROLLO_*` usage with generic names:

- `CHROLLO_DB_PATH` -> `DB_PATH`
- `CHROLLO_UPLOADS_DIR` -> `UPLOADS_DIR`
- `CHROLLO_CONVERSATIONS_DIR` -> `CONVERSATIONS_DIR`
- `CHROLLO_CONVERSATION_TTL_SECONDS` -> `CONVERSATION_TTL_SECONDS`
- `CHROLLO_PASSWORD_PEPPER` -> `PASSWORD_PEPPER`
- `CHROLLO_API_KEY` -> `LLM_API_KEY`
- `CHROLLO_SESSION_TTL_SECONDS` -> `SESSION_TTL_SECONDS`
- `CHROLLO_VERIFICATION_TTL_SECONDS` -> `VERIFICATION_TTL_SECONDS`
- `CHROLLO_RESET_TTL_SECONDS` -> `RESET_TTL_SECONDS`
- `CHROLLO_FRONTEND_BASE_URL` -> `FRONTEND_BASE_URL`
- `CHROLLO_ALLOWED_TOOLS` -> `ALLOWED_TOOLS`
- `CHROLLO_ASSISTANT_MODEL` -> `ASSISTANT_MODEL`
- `CHROLLO_COVERS_DIR` -> `COVERS_DIR`
- `CHROLLO_SECURE_COOKIES` -> `SECURE_COOKIES`
- `CHROLLO_ENV` -> `APP_ENV`

New auth toggles:

- `AUTH_MODE` = `disabled` | `enabled` (default: `disabled`)
- `AUTH_VERIFICATION_REQUIRED` = `true` | `false` (default: `false`)

---

### Task 1: Add config surface for auth mode + rename env vars

**Files:**
- Modify: `backend/app/config.py`
- Test: `backend/tests/test_config.py`

**Step 1: Write failing tests**

Add tests proving the new env vars are read and `CHROLLO_*` no longer works.

```python
def test_env_var_mapping(monkeypatch):
    monkeypatch.setenv("DB_PATH", "/tmp/lib.db")
    monkeypatch.setenv("UPLOADS_DIR", "/tmp/uploads")
    monkeypatch.setenv("LLM_API_KEY", "key")
    assert config.get_db_path() == "/tmp/lib.db"
    assert config.get_uploads_dir() == "/tmp/uploads"
    assert config.get_llm_api_key() == "key"
```

Add tests for auth mode defaults:

```python
def test_auth_mode_defaults(monkeypatch):
    monkeypatch.delenv("AUTH_MODE", raising=False)
    monkeypatch.delenv("AUTH_VERIFICATION_REQUIRED", raising=False)
    assert config.get_auth_mode() == "disabled"
    assert config.get_auth_verification_required() is False
```

**Step 2: Run test to verify it fails**

Run: `uv run pytest backend/tests/test_config.py::test_env_var_mapping -v`
Expected: FAIL (config still reading CHROLLO_ names)

**Step 3: Implement minimal config changes**

In `backend/app/config.py`:
- Replace `CHROLLO_*` lookups with new names listed above
- Add `get_auth_mode()` and `get_auth_verification_required()` helpers
- Update `get_password_pepper()` error message to mention `PASSWORD_PEPPER`
- Update `get_llm_api_key()` to read `LLM_API_KEY`
- Update `get_secure_cookies()` to read `SECURE_COOKIES` and `APP_ENV`

**Step 4: Run test to verify it passes**

Run: `uv run pytest backend/tests/test_config.py::test_env_var_mapping -v`
Expected: PASS

**Step 5: Commit**

```bash
git add backend/app/config.py backend/tests/test_config.py
git commit -m "feat: rename env vars and add auth mode config"
```

---

### Task 2: Add backend config endpoint

**Files:**
- Modify: `backend/app/schemas.py`
- Modify: `backend/app/main.py`
- Test: `backend/tests/test_api.py`

**Step 1: Write failing test**

Add a config endpoint test in `backend/tests/test_api.py`:

```python
def test_get_config_returns_auth_mode(api_client, monkeypatch):
    client, _, _, _ = api_client
    monkeypatch.setattr(config, "get_auth_mode", lambda: "disabled")
    monkeypatch.setattr(config, "get_auth_verification_required", lambda: False)
    response = client.get("/api/config")
    assert response.status_code == 200
    assert response.json() == {
        "auth_mode": "disabled",
        "auth_verification_required": False,
    }
```

**Step 2: Run test to verify it fails**

Run: `uv run pytest backend/tests/test_api.py::test_get_config_returns_auth_mode -v`
Expected: FAIL (route missing)

**Step 3: Implement minimal schema + endpoint**

- Add a `ConfigResponse` model to `backend/app/schemas.py` with fields:
  - `auth_mode: Literal["disabled", "enabled"]`
  - `auth_verification_required: bool`
- Add `GET /api/config` in `backend/app/main.py` returning the config values.

**Step 4: Run test to verify it passes**

Run: `uv run pytest backend/tests/test_api.py::test_get_config_returns_auth_mode -v`
Expected: PASS

**Step 5: Commit**

```bash
git add backend/app/schemas.py backend/app/main.py backend/tests/test_api.py
git commit -m "feat: expose runtime app config"
```

---

### Task 3: Implement local-first no-auth bootstrap

**Files:**
- Modify: `backend/app/services/users.py`
- Modify: `backend/app/main.py`
- Test: `backend/tests/test_api.py`

**Step 1: Write failing test**

Add a test ensuring `GET /api/auth/me` returns authenticated and sets cookie when auth is disabled.

```python
def test_auth_me_bootstraps_local_user(api_client, monkeypatch):
    client, db_path, _, _ = api_client
    monkeypatch.setattr(config, "get_auth_mode", lambda: "disabled")
    response = client.get("/api/auth/me")
    assert response.status_code == 200
    assert response.json()["status"] == "authenticated"
    assert "chrollo_session" in response.cookies
    with closing(sqlite3.connect(db_path)) as conn:
        user_row = conn.execute("SELECT email FROM users").fetchone()
    assert user_row is not None
```

**Step 2: Run test to verify it fails**

Run: `uv run pytest backend/tests/test_api.py::test_auth_me_bootstraps_local_user -v`
Expected: FAIL (auth mode ignored)

**Step 3: Implement minimal bootstrap logic**

- Add a helper in `backend/app/services/users.py`:
  - `get_or_create_local_user(conn) -> int`
  - Use a fixed email (e.g., `local@chrollo.app`), `is_verified=1`, and a placeholder password hash/salt. The password and salt should be constants for local dummy user. 
- In `backend/app/main.py` `auth_me` handler:
  - If `get_auth_mode() == "disabled"`, ensure local user exists.
  - Create a new session token and set cookie via `_set_session_cookie`.
  - Return `AuthStatusResponse(status="authenticated")`.

**Step 4: Run test to verify it passes**

Run: `uv run pytest backend/tests/test_api.py::test_auth_me_bootstraps_local_user -v`
Expected: PASS

**Step 5: Commit**

```bash
git add backend/app/services/users.py backend/app/main.py backend/tests/test_api.py
git commit -m "feat: bootstrap local user in no-auth mode"
```

---

### Task 4: Implement auth enabled / verification optional flow

**Files:**
- Modify: `backend/app/main.py`
- Test: `backend/tests/test_api.py`

**Step 1: Write failing tests**

Add tests that when verification is disabled:
- signup returns authenticated and sets a session cookie
- login accepts unverified users and marks them verified

```python
def test_signup_skips_verification_when_disabled(api_client, monkeypatch):
    client, _, _, _ = api_client
    monkeypatch.setattr(config, "get_auth_mode", lambda: "enabled")
    monkeypatch.setattr(config, "get_auth_verification_required", lambda: False)
    response = client.post("/api/auth/signup", json={"email": _random_email(), "password": "password123"})
    assert response.status_code == 200
    assert response.json()["status"] == "authenticated"
    assert "chrollo_session" in response.cookies
```

**Step 2: Run test to verify it fails**

Run: `uv run pytest backend/tests/test_api.py::test_signup_skips_verification_when_disabled -v`
Expected: FAIL

**Step 3: Implement minimal logic**

- In `signup`, branch on `get_auth_verification_required()`:
  - If false, set `is_verified = 1`, create session, set cookie, return authenticated.
  - If true, keep current verification token response.
- In `login`, if user is unverified but verification is disabled, mark user verified and allow login.

**Step 4: Run test to verify it passes**

Run: `uv run pytest backend/tests/test_api.py::test_signup_skips_verification_when_disabled -v`
Expected: PASS

**Step 5: Commit**

```bash
git add backend/app/main.py backend/tests/test_api.py
git commit -m "feat: allow auth without email verification"
```

---

### Task 5: Update frontend to consume runtime config

**Files:**
- Create: `frontend/src/hooks/useAppConfig.ts`
- Modify: `frontend/src/App.tsx`
- Modify: `frontend/src/hooks/useAuth.ts`
- Test: `frontend/src/App.test.tsx`

**Step 1: Write failing tests**

Add frontend tests to assert config toggles auth UI:

```tsx
it('skips login UI when auth is disabled', async () => {
  vi.stubGlobal('fetch', vi.fn((url) => {
    if (url === '/api/config') {
      return Promise.resolve(createResponse({ auth_mode: 'disabled', auth_verification_required: false }))
    }
    if (url === '/api/auth/me') {
      return Promise.resolve(createResponse({ status: 'authenticated' }))
    }
    return Promise.resolve(createResponse([]))
  }))

  renderApp()
  expect(await screen.findByRole('heading', { name: /how can i help you today\?/i })).toBeInTheDocument()
})
```

**Step 2: Run test to verify it fails**

Run: `bun --cwd frontend run test -- App -t "skips login UI" --run`
Expected: FAIL (app ignores config)

**Step 3: Implement minimal frontend config flow**

- Create `useAppConfig` to fetch `/api/config` and expose `status`, `authMode`, `verificationRequired`.
- In `App.tsx`, block rendering until config is loaded.
- If `authMode === 'disabled'`, skip auth routes and treat the app as authenticated.
- Keep auth components intact and route to them only when auth is enabled.

Include detailed inline comments for any new non-trivial logic.

**Step 4: Run test to verify it passes**

Run: `bun --cwd frontend run test -- App -t "skips login UI" --run`
Expected: PASS

**Step 5: Commit**

```bash
git add frontend/src/hooks/useAppConfig.ts frontend/src/App.tsx frontend/src/hooks/useAuth.ts frontend/src/App.test.tsx
git commit -m "feat: gate auth UI on runtime config"
```

---

### Task 6: Update env var usage across tests + docs

**Files:**
- Modify: `backend/tests/**/*.py`
- Modify: `README.md`
- Modify: `PROGRESS.md`
- Modify: `docs/plans/*.md` (replace stale env var references)

**Step 1: Write failing test (spot-check)**

Pick one test file using `CHROLLO_*` and update it, then run that test to ensure no stale usage remains.

**Step 2: Update all references**

- Replace `CHROLLO_*` env var references in tests and docs using the mapping.
- Update README configuration section to document new names.
- Update `PROGRESS.md` entries that reference the old names.

**Step 3: Run focused tests**

Run: `uv run pytest backend/tests/test_config.py -v`
Expected: PASS with new names

**Step 4: Commit**

```bash
git add backend/tests README.md PROGRESS.md docs/plans
git commit -m "docs: rename env vars everywhere"
```

---

### Task 7: Update README (after auth changes)

**Files:**
- Modify: `README.md`

**Step 1: Rewrite sections**

Include:
- Clear project description and current scope
- Local setup steps using a single Makefile target for dependencies (e.g., `make install`), plus db init and dev servers
- Auth mode options (no-auth, auth w/out verification, auth w/ verification)
- Limitations/WIP list (email verification token copy, logout not present, etc.)

**Step 2: Run no tests (doc-only)**

**Step 3: Commit**

```bash
git add README.md
git commit -m "docs: refresh README for auth modes and setup"
```

---

### Task 8: Full verification

**Step 1: Run full checks**

Run: `make check`
Expected: PASS

**Step 2: Commit any fixes**

Commit if required.

---

## Notes

- Keep auth UI components and endpoints intact; only gate their use via config.
- No backward compatibility for `CHROLLO_*` env vars.
- In no-auth mode, do not require `PASSWORD_PEPPER` at startup.
- Frontend must read config from backend on load; do not add frontend-only flags.

## Release plan (when ready)

- Use GitHub releases as reference points for feature sets, without binaries.
- Start at `v1.0.0` and follow SemVer for future releases.
- Maintain a `CHANGELOG.md` with an Unreleased section; move items into the tagged release.
- Before tagging, ensure `make check` passes and README reflects current behavior.
- Create an annotated tag and publish a GitHub release with a short summary + highlights.
