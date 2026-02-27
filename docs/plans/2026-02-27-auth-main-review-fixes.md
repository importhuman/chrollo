# Auth Main Review Fixes Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Address main.py review comments by relocating auth/token helpers, fixing import placement, adding P2 tech debt, and reordering password-reset validation with tests.

**Architecture:** Move auth/session helper functions out of `backend/app/main.py` into a focused service module used by API handlers. Add a regression test for password-reset validation order, update routing code to use the new helpers, and record the revoke-oldest behavior as P2 tech debt without changing the API yet.

**Tech Stack:** FastAPI, SQLite, pytest

---

### Task 1: Identify helper migration target and touch points

**Files:**
- Modify: `backend/app/main.py`
- Modify: `backend/app/services/auth.py` or Create: `backend/app/services/auth_helpers.py`

**Step 1: Decide destination module**
- Prefer adding helpers to `backend/app/services/auth.py` if it keeps responsibilities clear.
- Otherwise create `backend/app/services/auth_helpers.py` and import from main.

**Step 2: List helpers to move**
- `_future_iso`, `_token_expired`, `_store_revoke_token`, `_consume_revoke_token`, `_set_session_cookie`.

**Step 3: Check for existing equivalents**
- Confirm `backend/app/services/users.py` has `parse_iso` and time helpers; avoid duplicating logic.

---

### Task 2: Add failing test for password-reset confirm order

**Files:**
- Modify: `backend/tests/test_api.py`

**Step 1: Write the failing test**

```python
def test_password_reset_confirm_checks_token_before_password(api_client):
    client, _, _, _ = api_client
    response = client.post(
        "/api/auth/password-reset/confirm",
        json={
            "token": "invalid",
            "password": "short",
            "confirm_password": "mismatch",
        },
    )
    assert response.status_code == 400
    assert response.json()["detail"] == "Invalid or expired token"
```

**Step 2: Run test to verify it fails**

Run: `uv run pytest backend/tests/test_api.py::test_password_reset_confirm_checks_token_before_password -v`
Expected: FAIL with current password validation message.

---

### Task 3: Implement minimal fix in password-reset confirm

**Files:**
- Modify: `backend/app/main.py`

**Step 1: Reorder validation**
- Move token lookup/expiry check before password mismatch/length checks.
- Ensure behavior matches test expectation.

**Step 2: Run test to verify it passes**

Run: `uv run pytest backend/tests/test_api.py::test_password_reset_confirm_checks_token_before_password -v`
Expected: PASS.

---

### Task 4: Move auth/session helpers out of main.py

**Files:**
- Modify: `backend/app/main.py`
- Modify: `backend/app/services/auth.py` or Create: `backend/app/services/auth_helpers.py`

**Step 1: Add tests for moved helpers if new behavior is introduced**
- If moving only, no new behavior; skip tests.

**Step 2: Move helper functions**
- Relocate functions listed in Task 1 to the chosen service module.
- Keep behavior identical; no refactors.

**Step 3: Update imports and usage**
- Update `backend/app/main.py` to call the service helpers.
- Remove the mid-function imports in `create_book` and use top-level imports already present.

**Step 4: Run focused tests if needed**

Run: `uv run pytest backend/tests/test_api.py::test_session_limit_returns_revoke_token -v`
Expected: PASS.

---

### Task 5: Log P2 tech debt

**Files:**
- Modify: `docs/tech-debt.md`

**Step 1: Add a P2 item**
- Note that `/api/auth/sessions/revoke-oldest` should be authenticated and not require a revoke token.

---

### Task 6: Full verification

**Step 1: Run full check**

Run: `make check`
Expected: PASS.

---

### Task 7: Commit (if requested)

**Step 1: Stage files**
- Use `git status` then `git add <paths>` (no `git add -A`).

**Step 2: Commit**
- Example: `git commit -m "fix: reorganize auth helpers and reset checks"`
