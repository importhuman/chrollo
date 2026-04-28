# Implementation Plan: Session Limit Turnover

**Branch**: `001-session-limit-turnover` | **Date**: 2026-04-28 | **Spec**: [`specs/001-session-limit-turnover/spec.md`](spec.md)
**Input**: Feature specification from `/specs/001-session-limit-turnover/spec.md`

**Note**: This template is filled in by the `/speckit.plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Replace the current auth-session cap failure path with automatic backend turnover: when a
verified user logs in and already has four non-expired sessions, the backend will evict the
oldest eligible session, create the new session, and return the normal authenticated response.
The design stays inside the existing SQLite session model, reuses current FastAPI auth
endpoints and middleware, avoids schema/package changes, and proves behavior with backend
service/API tests plus the repository verification and coverage workflows.

## Technical Context

**Language/Version**: Python 3.14 backend; TypeScript 5.9 + React 19 frontend  
**Primary Dependencies**: FastAPI, Pydantic v2, stdlib sqlite3, Argon2, React, Vite, Vitest, Testing Library  
**Storage**: SQLite `users` and `sessions` tables; HTTP-only session cookie  
**Testing**: pytest + pytest-cov; Vitest + Testing Library; `make check`; `make coverage`; `make coverage-baseline` only after coverage is confirmed unchanged or improved  
**Target Platform**: Local-first web application served by FastAPI backend and Vite/React frontend  
**Project Type**: Web application  
**Performance Goals**: Login and protected-request behavior must remain a non-regression path; turnover adds only bounded per-user session lookup/delete/create work inside the existing login round-trip.  
**Constraints**: No DB schema changes; no new packages; red/green TDD; preserve 4-session cap; preserve generic auth UX; close DB connections; keep changes minimal and pattern-aligned.  
**Scale/Scope**: One authenticated user flow within the existing app; maximum 4 concurrent non-expired sessions per user; single backend service and current auth UI.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **Code Quality**: PASS — planned change is confined to the existing auth/session service,
  login endpoint, and closely related tests. No new persistence layer, schema, or package.
- **Testing**: PASS — add red/green coverage in `backend/tests/test_users_service.py` and
  `backend/tests/test_api.py` for under-cap login, exact-cap turnover, oldest-session
  eviction, expired-session exclusion, tie handling, and no raw ID leakage. Final
  verification uses `make check`, `make coverage`, and `make coverage-baseline` only when
  coverage is unchanged or better than the committed baseline.
- **UX Consistency**: PASS — successful turnover reuses the current authenticated login path.
  Evicted sessions reuse the existing generic unauthenticated backend response path; no new
  eviction-specific copy or internal identifiers are exposed.
- **Performance**: PASS — turnover uses the existing session table with one bounded scan of a
  single user’s sessions plus at most one delete and one insert. Verification is a code-path
  non-regression review backed by existing test coverage.
- **Exceptions**: None.

## Project Structure

### Documentation (this feature)

```text
specs/001-session-limit-turnover/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── auth-session-turnover.md
└── tasks.md
```

### Source Code (repository root)

```text
backend/
├── app/
│   ├── main.py
│   ├── middleware/
│   │   └── auth.py
│   └── services/
│       └── users.py
├── sql/
│   └── schema.sql
└── tests/
    ├── test_api.py
    └── test_users_service.py

frontend/
├── src/
│   ├── App.tsx
│   ├── api.ts
│   └── hooks/
│       └── useAuth.ts
└── src/components/auth/
    └── LoginScreen.tsx
```

**Structure Decision**: Use the existing web-application split. The implementation is expected
to be backend-first in `backend/app/services/users.py` and `backend/app/main.py`, with
frontend files reviewed only if the new backend behavior requires client-side cleanup.
Primary validation lives in backend tests because the regression originates in the login API
contract and session persistence behavior.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| None | - | - |
