# Tasks: Session Limit Turnover

**Input**: Design documents from `/specs/001-session-limit-turnover/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/auth-session-turnover.md, quickstart.md

**Tests**: Automated backend tests are REQUIRED for every story in this feature because login/session behavior changes.

**Organization**: Tasks are grouped by user story so each story can be implemented and validated independently.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g. `US1`, `US2`, `US3`)
- Every task includes an exact file path

## Phase 1: Setup (Shared Test Infrastructure)

**Purpose**: Prepare reusable auth/session test scaffolding before behavior changes.

- [X] T001 Add reusable session-seeding helpers for ordered active and expired sessions in `backend/tests/test_users_service.py`
- [X] T002 [P] Add shared login/session assertion helpers for auth API scenarios in `backend/tests/test_api.py`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared backend primitives and contract cleanup that every story depends on.

**⚠️ CRITICAL**: No user story work should start until this phase is complete.

- [X] T003 Create shared non-expired session ordering and oldest-session selection helpers in `backend/app/services/users.py`
- [X] T004 [P] Narrow the canonical auth payload contract away from login-driven `max_sessions` and `revoke_token` handling in `backend/app/schemas.py` and `frontend/src/hooks/useAuth.ts`

**Checkpoint**: Shared session-selection rules and auth payload contract are ready for story work.

---

## Phase 3: User Story 1 - Successful login under the session cap (Priority: P1) 🎯

**Goal**: Preserve the normal authenticated login path when a user has fewer than four non-expired sessions.

**Independent Test**: Enable auth, seed fewer than four non-expired sessions for one verified user, log in, and confirm the login succeeds, a new session is created, expired rows are ignored, and no existing non-expired session is removed.

### Tests for User Story 1 ⚠️

> **NOTE**: This is a regression-locking story. Add or tighten the tests first, then confirm whether existing code already satisfies them before making code changes.

- [X] T005 [P] [US1] Add service regression tests for under-cap session creation and expired-session exclusion in `backend/tests/test_users_service.py`
- [X] T006 [P] [US1] Add API regression tests for authenticated login below the cap with no identifier leakage in `backend/tests/test_api.py`

### Implementation for User Story 1

- [X] T007 [US1] Run the new under-cap regression tests in `backend/tests/test_users_service.py` and `backend/tests/test_api.py` before changing code and record whether behavior is already green in `specs/001-session-limit-turnover/tasks.md` — Result: already green; no US1 behavior change required.
- [X] T008 [US1] Only if US1 regression tests fail, make the minimum under-cap behavior fix in `backend/app/services/users.py` or `backend/app/main.py`
- [X] T009 [US1] Re-run the under-cap regression slice in `backend/tests/test_users_service.py` and `backend/tests/test_api.py`

**Checkpoint**: User Story 1 is complete once the regression tests pass and unchanged under-cap login behavior is proven.

---

## Phase 4: User Story 2 - Successful login at the session cap through oldest-session eviction (Priority: P1)

**Goal**: Allow a fifth login to succeed in one request by evicting the oldest non-expired session and keeping only four active sessions.

**Independent Test**: Seed exactly four non-expired sessions for one verified user, perform a fifth login, and confirm the response is `authenticated`, the oldest active session is evicted, and only four newest sessions remain active after repeated logins.

### Tests for User Story 2 ⚠️

> **NOTE**: Write these tests first and confirm they fail before changing implementation.

- [X] T010 [P] [US2] Add service tests for oldest-session eviction, tied timestamps, and four-newest retention in `backend/tests/test_users_service.py`
- [X] T011 [P] [US2] Add API tests for fifth-login turnover and removal of client-visible `max_sessions` or `revoke_token` login responses in `backend/tests/test_api.py`

### Implementation for User Story 2

- [X] T012 [US2] Implement automatic oldest-session turnover inside `create_session` and keep auxiliary oldest-session deletion aligned in `backend/app/services/users.py`
- [X] T013 [US2] Remove the login-time `SessionLimitError` branch from `/api/auth/login` while keeping `POST /api/auth/sessions/revoke-oldest` auxiliary in `backend/app/main.py`
- [X] T014 [US2] Align auth response typing with one-request turnover in `backend/app/schemas.py` and `frontend/src/hooks/useAuth.ts`

**Checkpoint**: User Story 2 should complete a fifth login in one request without leaking identifiers or exceeding four active sessions.

---

## Phase 5: User Story 3 - Evicted sessions are treated as logged out (Priority: P2)

**Goal**: Ensure an evicted client hits the same generic unauthenticated flow as any other invalid session on its next protected request.

**Independent Test**: After a turnover login evicts the oldest session, reuse the evicted cookie against `/api/auth/me` or `/api/books` and confirm the request is rejected generically and the client must log in again.

### Tests for User Story 3 ⚠️

> **NOTE**: Write these tests first and confirm they fail before changing implementation.

- [X] T015 [P] [US3] Add API tests for evicted-session requests to `/api/auth/me` and protected endpoints in `backend/tests/test_api.py`
- [X] T016 [P] [US3] Add cached-session invalidation coverage for deleted turnover tokens in `backend/tests/test_api.py`

### Implementation for User Story 3

- [X] T017 [US3] Audit and tighten deleted-session handling for cached and uncached tokens in `backend/app/middleware/auth.py` — Verified existing middleware already prunes cached deleted tokens and rejects uncached deleted tokens generically; no code change required.
- [X] T018 [US3] Verify post-eviction unauthenticated handling stays generic with no eviction-specific copy in `backend/app/main.py` and `frontend/src/App.tsx` — Verified existing backend/frontend copy already stays generic; no code change required.

**Checkpoint**: User Story 3 should force the evicted client back through the existing unauthenticated flow with no special messaging.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Cleanup, docs, and full verification across stories.

- [X] T019 [P] Remove obsolete max-session login retry coverage and dead auth-flow scaffolding in `backend/tests/test_api.py` and `backend/app/services/auth_helpers.py`
- [X] T020 [P] Refresh one-request turnover documentation in `specs/001-session-limit-turnover/contracts/auth-session-turnover.md` and `specs/001-session-limit-turnover/quickstart.md`
- [X] T021 Run repository verification for session turnover with `Makefile`, `backend/tests/test_api.py`, and `backend/tests/test_users_service.py` via `make check` and `make coverage`
- [X] T022 Run `make coverage-baseline` from `Makefile` only after confirming coverage is unchanged or improved

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: No dependencies; start immediately.
- **Phase 2 (Foundational)**: Depends on Phase 1; blocks all story work.
- **Phase 3 (US1)**: Depends on Phase 2.
- **Phase 4 (US2)**: Depends on Phase 2; can start after US1 regression scaffolding is in place, but lands after US1 because both touch `backend/app/services/users.py`, `backend/app/main.py`, and the same auth test files.
- **Phase 5 (US3)**: Depends on US2 because eviction behavior must exist before post-eviction handling can be validated.
- **Phase 6 (Polish)**: Depends on all story phases.

### User Story Dependencies

- **US1**: No dependency on other user stories after Foundational.
- **US2**: Shares core auth/session files with US1; execute after US1 to avoid file conflicts even though both are P1.
- **US3**: Depends on US2 turnover behavior.

### Within Each User Story

- Tests first and failing before implementation.
- Service-layer changes before endpoint or middleware integration.
- Story verification before moving to the next dependent story.

### Dependency Graph

- `Setup -> Foundational -> US1 -> US2 -> US3 -> Polish`

---

## Parallel Opportunities

- **Setup**: `T002` can run in parallel with `T001`.
- **Foundational**: `T004` can run in parallel with `T003`.
- **US1**: `T005` and `T006` can run in parallel.
- **US2**: `T010` and `T011` can run in parallel.
- **US3**: `T015` and `T016` can run in parallel.
- **Polish**: `T019` and `T020` can run in parallel before final verification.

### Parallel Example: User Story 1

```bash
Task: "T005 [US1] Add service tests for under-cap session creation and expired-session exclusion in backend/tests/test_users_service.py"
Task: "T006 [US1] Add API tests for authenticated login below the cap with no identifier leakage in backend/tests/test_api.py"
```

### Parallel Example: User Story 2

```bash
Task: "T010 [US2] Add service tests for oldest-session eviction, tied timestamps, and four-newest retention in backend/tests/test_users_service.py"
Task: "T011 [US2] Add API tests for fifth-login turnover and removal of client-visible max_sessions or revoke_token login responses in backend/tests/test_api.py"
```

### Parallel Example: User Story 3

```bash
Task: "T015 [US3] Add API tests for evicted-session requests to /api/auth/me and protected endpoints in backend/tests/test_api.py"
Task: "T016 [US3] Add cached-session invalidation coverage for deleted turnover tokens in backend/tests/test_api.py"
```

---

## Implementation Strategy

### MVP First

1. Complete Phase 1: Setup.
2. Complete Phase 2: Foundational.
3. Complete Phase 3: US1 regression preservation.
4. Complete Phase 4: US2 automatic turnover.
5. Validate login under the cap and at the cap before moving to eviction follow-up behavior.

### Incremental Delivery

1. Ship shared session-selection helpers and canonical auth payload cleanup.
2. Lock in unchanged under-cap behavior with US1 tests and code.
3. Add one-request turnover with US2 tests and code.
4. Add post-eviction unauthenticated verification with US3.
5. Finish with cleanup, docs, `make check`, `make coverage`, and conditional `make coverage-baseline`.

### Parallel Team Strategy

1. One developer prepares `backend/tests/test_users_service.py` while another prepares `backend/tests/test_api.py` in Phase 1.
2. After Foundational, tests inside each story can be split across service and API files.
3. Merge service-layer changes before endpoint and middleware tasks because `backend/app/services/users.py` is the central dependency.

---

## Notes

- `[P]` means different files or non-blocking cleanup that can proceed independently.
- Every story in this feature requires backend test coverage before implementation because auth behavior changes.
- Keep changes minimal: no schema changes, no new packages, no new client-side turnover flow.
- Use `make coverage-baseline` only after coverage is confirmed unchanged or improved.
