# S02 — Research

**Date:** 2026-05-07

## Summary

S02 is a targeted cleanup slice owned by R005, R006, and R007. The shared turnover policy already lives in `backend/app/services/users.py:create_session()` and all in-scope session minting flows already pass through that seam, so this slice is not about changing turnover again. It is about deleting the obsolete public `max_sessions` / `revoke-oldest` contract that still exists in the enabled-auth login path and proving that an evicted token later behaves like a normal unauthenticated request.

The remaining stale contract is concentrated and easy to scope: `backend/app/main.py` still catches `users.SessionLimitError` in `/api/auth/login` and exposes `status="max_sessions"` plus a `revoke_token`; `backend/app/schemas.py` still models that response and the revoke request payload; `backend/app/services/auth_helpers.py` exists only to mint/consume revoke tokens; and `frontend/src/hooks/useAuth.ts` still types `revoke_token` even though `frontend/src/App.tsx` no longer has any UI branch that uses it. Existing auth middleware already gives the right stale-session behavior: `backend/app/middleware/auth.py:require_user()` returns 401 for missing, invalid, expired, or deleted sessions, and in disabled-auth mode `/api/auth/me` already bootstraps a fresh session through the normal path.

## Recommendation

Remove the old contract end-to-end rather than keeping compatibility shims. Follow D003 and the S01 pattern: keep session turnover as silent backend policy, let login/verify/signup/bootstrap always return normal authenticated success, and let later use of an evicted cookie fail through the existing unauthenticated path. The cleanup should start in backend runtime/schema code, then tighten API tests, then shrink frontend auth payload typing and add one UI-level regression test proving normal login handling with no special max-session branch.

Relevant loaded-skill guidance:
- `react-best-practices`: keep the frontend change narrow and derived-state driven; no new auth state machine is needed for this cleanup.
- `verify-before-complete`: planner should require fresh targeted backend + frontend test evidence after the last change before treating the slice as complete.

## Implementation Landscape

### Key Files

- `backend/app/main.py` — still contains the obsolete enabled-auth login fallback at `@app.post("/api/auth/login")` (`lines 833-841`) that catches `users.SessionLimitError` and returns `AuthStatusResponse(status="max_sessions", revoke_token=...)`; also still exposes `POST /api/auth/sessions/revoke-oldest` (`lines 875-886`). `/api/auth/me` disabled-auth bootstrap (`lines 751-764`), signup auto-login (`lines 785-796`), and verify sign-in (`lines 854-873`) already use the shared `users.create_session()` seam and should remain on the normal authenticated path.
- `backend/app/schemas.py` — `RevokeSessionRequest` (`lines 107-108`) exists only for the obsolete revoke endpoint; `AuthStatusResponse.status` still includes `"max_sessions"` (`lines 111-119`) and `revoke_token` remains an optional response field (`line 125`).
- `backend/app/services/auth_helpers.py` — revoke-token storage/consumption is isolated here (`_store_revoke_token`, `_consume_revoke_token`) plus shared cookie helpers. If the revoke endpoint is deleted, only `_future_iso`, `_token_expired`, and `_set_session_cookie` appear structurally relevant to auth routes.
- `backend/app/services/users.py` — `create_session()` already performs silent oldest-active turnover (`lines 140-155`). `revoke_oldest_session()` (`lines 181-191`) becomes dead if the public revoke flow is removed. `SessionLimitError` is still defined and should be checked for remaining live callers after cleanup.
- `backend/app/middleware/auth.py` — `require_user()` (`lines 56-120`) is the authoritative stale-session behavior. For an evicted token, the middleware re-reads the DB even for cached sessions (`lines 67-77`) and returns 401 `Invalid session` when the session row is gone; if expired it deletes the row and returns 401 `Session expired`. This is the existing unauthenticated path S02 should prove, not replace.
- `backend/tests/test_api.py` — already has the right anchors for this slice: `test_session_limit_turnover_keeps_login_authenticated` (`lines 846-860`) proves login no longer needs a negotiation path, and `test_logout_invalidates_cached_session` (`lines 827-843`) is the closest stale-session precedent. Add explicit stale-evicted-session coverage here, ideally by saving the oldest seeded token before turnover, forcing the client cookie back to that evicted token, then asserting a protected route returns 401 in enabled-auth mode. Also check `/api/auth/me` in disabled-auth mode as a normal recovery path if you want route-level evidence for the milestone acceptance wording.
- `frontend/src/hooks/useAuth.ts` — `AuthPayload` still exposes `revoke_token?: string` (`lines 6-14`) although the hook behavior already treats only `authenticated` as success and otherwise returns payloads transparently. This is the natural place to remove stale payload typing.
- `frontend/src/App.tsx` — auth submission handlers (`lines 174-253`) already implement the desired simplified contract: authenticated navigates home, `invalid_credentials` maps to error text, everything else becomes generic status/error messaging. There is no `max_sessions` branch to preserve. This file may not need runtime changes unless types narrow.
- `frontend/src/App.test.tsx` — current auth tests cover unauthenticated rendering and disabled-auth bootstrap, but there is no regression asserting that a login-at-cap response with ordinary `authenticated` status routes straight into the authenticated UI without any max-session detour. Add the single frontend proof required by the milestone here.

### Build Order

1. **Backend contract deletion first.** Remove the login `SessionLimitError` fallback, revoke-oldest endpoint, revoke-token helper imports, and schema variants/fields that only support the obsolete public flow. This retires R006/R007 at the actual API boundary and prevents the planner from preserving dead compatibility code by accident.
2. **Backend stale-session proof second.** Extend `backend/tests/test_api.py` to prove two things after turnover: (a) login still succeeds at cap with ordinary authenticated response and no revoke payload, and (b) the evicted oldest token now gets a 401 on a protected request through `require_user()`. Optionally include disabled-auth `/api/auth/me` follow-through if you want direct evidence of the bootstrap-on-later-use path.
3. **Frontend type/test cleanup last.** Remove `revoke_token` from `AuthPayload` and add one UI regression test in `frontend/src/App.test.tsx` that stubs `/api/auth/login` to return `{status: 'authenticated'}` and proves the app transitions to the authenticated surface with no need for any max-session branch. Because `App.tsx` already follows the desired control flow, frontend runtime edits should stay minimal.

### Verification Approach

- Backend targeted tests:
  - `uv run pytest backend/tests/test_api.py -q -k "session_limit or logout_invalidates_cached_session or auth_me_bootstraps_local_user or login_sets_cookie_after_verification"`
  - If you add a new explicit stale-evicted-session test, include it in the `-k` filter.
- Frontend targeted tests:
  - `bun --cwd frontend run test -- App.test.tsx`
  - If frontend typing changes ripple, also run `bun --cwd frontend run lint`.
- Fresh completion gate for the slice before handoff to S03:
  - `make check` remains S03’s full proof, but S02 should still finish with fresh targeted backend + frontend evidence in the current message per `verify-before-complete`.

## Constraints

- `AUTH_MODE=disabled` uses `/api/auth/me` as the bootstrap seam (`backend/app/main.py:751-764`), so stale-session behavior there should be expressed as normal bootstrap/authenticated flow rather than a bespoke revoke response.
- `require_user()` checks the DB even when a token is cached in memory (`backend/app/middleware/auth.py:63-77`), so tests for evicted tokens can safely reuse a previously valid token and still expect a 401 after deletion.
- Frontend/project rules require Bun for frontend commands and minimal focused component changes; do not introduce a new auth state model just to remove a dead response field.

## Common Pitfalls

- **Only deleting frontend types** — the real leakage surface is still the backend login response and revoke endpoint. Remove the API contract first.
- **Testing stale sessions with logout instead of turnover** — logout already has coverage. S02 needs turnover-specific proof that the *evicted oldest* token is unauthenticated later.
- **Forgetting disabled-auth semantics** — in no-auth mode the correct later behavior is a fresh `/api/auth/me` bootstrap, not a persistent 401 UX.
- **Leaving dead backend helpers behind** — after endpoint removal, `auth_helpers.py` and `users.py` may contain orphaned revoke helpers/functions that should be deleted or at least checked for zero callers.

## Skills Discovered

| Technology | Skill | Status |
|------------|-------|--------|
| React frontend/auth UI | installed `react-best-practices` | available |
| Frontend UI/tests | installed `frontend-design` | available |
| FastAPI auth APIs | `auth0/agent-skills@auth0-fastapi-api` | available via `npx skills add auth0/agent-skills@auth0-fastapi-api` |

