# Phase 5 Status Snapshot (2026-02-09)

## Completed so far
- Added multi-user schema (`users`, sessions, tokens) plus database helpers that accept `user_id`, enforce normalized metadata, and codelock `insert_books`/`list_books` around the new structure.
- Implemented Argon2 auth stack, session + revoke token flow, per-user directories, `require_user` middleware, and auth API endpoints (signup/login/logout/verify/reset/change/revoke) with verification/email/in-memory caches.
- Built metadata validation service with regex/coercion, added metadata vocabulary endpoint, and data flows that sanitize status/tags/genres for storage and frontend consumption.
- Rebuilt frontend app into an auth-gated experience (login/signup/verify/reset/change screens, metadata-aware review modal, fetch helpers using `fetchWithCredentials`, new hooks `useAuth`/`useMetadataVocabulary`) plus updated tests.

## Tasks 4 & 5 — Resolved (2026-02-09)
All items below have been fixed and verified via `make check`:

1. **Metadata plumbing** — `library.list_books` switched from dict `.get()` to `BookMetadata` attribute access (`book.metadata.reading_status`, `book.metadata.tags`). Test assertion in `test_library_service.py` updated accordingly.
2. **Frontend tests** — All 9 failing tests fixed: added `stubAuthAwareFetch` mocks for `/api/auth/me`, replaced sync `getBy*` queries with async `findBy*` to wait for auth resolution, removed stale "Expand sidebar" clicks (sidebar now starts expanded in auth-gated app).
3. **Database test** — `test_insert_books_treats_string_tags_as_empty_list` renamed to `test_insert_books_sanitizes_metadata` and updated to use valid Pydantic inputs (duplicate/whitespace tags) instead of int-in-string-list.
4. **Verification** — `make check` passes: 70 backend tests, 13 frontend tests, lint and format clean.
