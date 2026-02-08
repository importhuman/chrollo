# Phase 5 Status Snapshot (2026-02-09)

## Completed so far
- Added multi-user schema (`users`, sessions, tokens) plus database helpers that accept `user_id`, enforce normalized metadata, and codelock `insert_books`/`list_books` around the new structure.
- Implemented Argon2 auth stack, session + revoke token flow, per-user directories, `require_user` middleware, and auth API endpoints (signup/login/logout/verify/reset/change/revoke) with verification/email/in-memory caches.
- Built metadata validation service with regex/coercion, added metadata vocabulary endpoint, and data flows that sanitize status/tags/genres for storage and frontend consumption.
- Rebuilt frontend app into an auth-gated experience (login/signup/verify/reset/change screens, metadata-aware review modal, fetch helpers using `fetchWithCredentials`, new hooks `useAuth`/`useMetadataVocabulary`) plus updated tests.

## Remaining work for Tasks 4 & 5
1. **Metadata plumbing** – make sure `database.insert_books`/`library.list_books` and persistence consumers safely handle `BookMetadata` so `.get()`-style accessors aren’t called on Pydantic models; keep tests aligning with sanitized dicts.
2. **Frontend tests/types** – ensure every `fetch()` stub uses `createResponse` so `tsc` sees valid `Response` objects, handle optional `RequestInit`, and re-run `tsc -b`/Vitest to capture regressions after the expanded auth flow.
3. **Task 4 finishers** – confirm metadata dropdowns populate from `/api/metadata/vocabulary`, backend responses include custom options, frontend review modal and APIs use sanitized metadata, and update `PROGRESS.md` once verified.
4. **Task 5 finishers** – ensure all user-scoped endpoints (books/chat/assist/drafts/persist) pass tests, session gating works, and per-user persistence directories plus CLI flows are complete.

## Immediate next actions
1. Fix backend metadata serialization helper to accept both dicts and `BookMetadata` instances.
2. Re-run `uv run pytest backend/tests/test_api.py backend/tests/test_library_service.py backend/tests/test_database.py`.
3. Clean up fetch stubs and rerun `tsc -b` plus frontend tests.
4. Update `PROGRESS.md`/roadmap entries once the above tests pass.
