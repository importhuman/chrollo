# Chrollo Project Progress

**Current Status:** Phase 5 (Multi-User & Security)
**Overall Completion:** ~63%

---

## 📅 Log: 2026-05-27
- [x] Fixed auth session turnover regressions in backend API tests and the frontend App test flow, unblocking `make check`.

## 📅 Log: 2026-03-04
- [x] Add pillow as dependency to support Qwen models for image processing.
- [x] Refreshed unified library after assistant-driven CRUD tool logs, with App test coverage and `make check` verification.

## 📅 Log: 2026-03-03
- [x] Queued cover fetches for manual book adds, added tool-path enrichment for missing ISBNs, and kept `assistant://manual` image sentinel intact.
- [x] Gated pending drafts to non-empty draft_id, removed verification transcript prompts, and aligned verification start with trimmed ids; `make check` passing.
- [x] Filtered tool-call messages out of the chat transcript and verified in the UI.
- [x] Added App-level coverage to ensure manual add refreshes the unified library list.
- [x] Assistant composer auto-resizes up to a 30vh cap, with Chrome DevTools UI verification.

## 📅 Log: 2026-03-01
- [x] Updated README quick start steps and documented secure-cookie/password transport guidance.
- [x] Updated pre-auth UI branding (single Chrollo headline + AI-powered tagline), removed login change-password action, and renamed signup email label; verified with `make test`.
- [x] Verified dev and prod compose flows with `AUTH_MODE=disabled`.
- [x] Ensured no-auth mode bootstraps `/api/auth/me` before protected data loads.
- [x] Moved `.env.example` to repo root and added backend loading for root `.env` values.

## 📅 Log: 2026-02-27
- [x] Added auth mode config helpers, renamed env vars, and updated config tests to use the new names.
- [x] Exposed `/api/config` with `auth_mode` + `auth_verification_required` and covered it in API tests.
- [x] Bootstrapped no-auth sessions by creating a local user on `/api/auth/me` when auth is disabled.
- [x] Allowed signup/login flows without email verification when verification is disabled.
- [x] Added frontend runtime config gating (`useAppConfig`) to skip auth UI when auth is disabled, with App test coverage.
- [x] Updated legacy `CHROLLO_*` environment variable references across tests/docs, and adjusted lifespan to allow missing `PASSWORD_PEPPER` when auth is disabled.
- [x] Refreshed README to document auth modes, configuration knobs, and current limitations.
- [x] Removed `detect_books` from the default assistant tool allowlist since it is not an LLM tool.

## 📅 Log: 2026-02-24
- [x] **Auth UX:** Stabilized draft metadata inputs by keying tag/genre add fields to book ids and routed assistant/draft/conversation fetches through `fetchWithCredentials` for auth consistency; `make check` passing.
- [x] **Infra:** Made `test_lifespan_requires_llm_api_key` deterministic by clearing `LOCAL_LLM_URL` in the test and re-ran `make check`.
- [x] **Assistant UI:** Removed the helper hint under the unified chat input and centered the theme toggle in the sidebar.
- [x] **Assistant UI:** Support attaching multiple images, append selections, and remove individual attachments before sending; ensured only remaining files are sent to `/api/assistant` with new App-level test coverage.
- [x] **Assistant UI:** Swapped the pending-attachment remove badge to a scoped opaque red pill with a white cross icon for visibility; kept library delete buttons unchanged. (No tests run for this style tweak.)

## 📅 Log: 2026-02-23
- [x] **Library UI:** Added bulk edit modal for selected books to set reading status and add/remove tags/genres via `/api/books/bulk-metadata`, with App-level test coverage.
- [x] **UI resilience:** Prevented controls from spilling outside cards on small viewports by adding wrap/min-width/word-break guards across library cards, modals, and top-level panes; codified the rule in AGENTS.
- [x] **Library UI:** Fixed inline notes editing—removed the toggle so every edit-mode card immediately shows the notes textarea (grid + list share the same behavior), keeping metadata chips and notes separate for clarity.
- [x] **Library UI:** Fixed bulk-delete feedback so the "Delete Selected" control disappears and the remaining cards reload once `/api/books` returns 204; updated the client to expect 204 and added Vitest coverage for the entire flow.
- [x] **Library UI:** Inline edit mode now exposes reading status, genre, and tag controls powered by `LibraryMetadataEditor`, with metadata vocab support + tests for each interaction.
- [x] **Tests:** `bun --cwd frontend test src/components/LibraryGrid.test.tsx --run`, `bun --cwd frontend test src/components/LibraryList.test.tsx --run`, `bun --cwd frontend test src/App.test.tsx --run`

## 📅 Log: 2026-02-17
- [x] **Phase 5 - Task 11 (Library Edit Mode):** Re-implemented and fixed subtasks 11.1-11.7 across backend/frontend, including soft delete scoping, API contract alignment, edit-mode UI controls, inline editing, and test coverage updates.
- [x] **Phase 5 - Task 11 (Library Edit Mode):** Implemented subtasks 11.1-11.7:
  - 11.7: Created EditBookModal.tsx, added checkbox selection and delete button to LibraryGrid
  - 11.6: Added Edit Library button in Sidebar with Cancel/Delete controls
  - 11.5: Added edit mode state in App.tsx (isLibraryEditing, selectedBookIds)
  - 11.4: Added frontend API functions (updateBook, deleteBook, deleteBooks, updateBooksMetadata, createBook)
  - 11.3: Added API endpoints (PUT/DELETE/PATCH/POST /api/books), request schemas
  - 11.2: Created `update_book()` function in library.py, refactored tools.py
  - 11.1: Added `deleted_at` column for soft delete in schema, updated list_books filter
- [x] UI: Added resizable split view for unified view - draggable divider between chat and library panes, persists to localStorage, bounds 30%-70%
- [x] UI: Fixed placeholder covers - backend returns 404 for missing cover files, frontend shows emoji when 404

---

## 📅 Log: 2026-02-16
- [x] Added local LLM support via Ollama - new `LOCAL_LLM_URL` env var, config helper, and litellm base_url integration for both assistant and detection services.
- [x] Refactored API key check to lifespan - now validates API key is required only when LOCAL_LLM_URL is not set, keeping config functions distinct (single responsibility).
- [x] Removed find_duplicates tool - LLM handles duplicates via list_books.
- [x] UI: Removed auto-switch logic - library pane hides on small screens, no view switching
- [x] UI: Changed library panel breakpoint from lg (1024px) to md (768px) so library shows when DevTools/Network panel is open.
- [x] UI: Auto-switch to assistant view on narrow screens (< 768px), unified button disabled on mobile, save view preference to localStorage.
- [x] UI: Show actual genre/tag values instead of counts in LibraryGrid
- [x] UI: Add color coding for reading status badges (read=green, to be read=blue, abandoned=red).
- [x] UI: Change send message icon from plane to right arrow.

---

## 📅 Log: 2026-02-14
- [x] Removed list_books successive calls guard from assistant tool loop.
- [x] Fixed cover loading issue - confirmed working (was browser cache issue, not code bug).
- [x] Fixed tool_execution_result to pass actual book data to LLM via tool result messages instead of just summary, so LLM can synthesize responses properly.
- [x] Fixed delete_books to accept string IDs (LLM passes strings) and updated tool schema to accept string array.
- [x] Fixed tool logs not persisting across conversation turns - now returns state.tool_logs + new tool_logs.
- [x] Fixed JSON string argument handling in _dispatch_tool_calls - LLM returns arguments as JSON string, not dict; added json.loads parsing.
- [x] Updated system prompt to guide LLM to call delete_books when user asks to remove books.

---

## 📅 Log: 2026-02-13
- [x] Added Docker-based dev/prod workflow (backend + frontend) with Bun-based frontend image, compose targets in Makefile, LOG_LEVEL config, and dev proxy fix for containerized Vite; logged prod compose proxy gap in tech debt.
- [x] Implemented assistant tool loop with bounded iterations + list_books soft guard, and externalized/cached the system prompt in markdown with tests.
- [x] **Phase 5 – Task 9:** Added `CHROLLO_API_KEY` (required for every LLM call) with a config helper, test fixture default, enforced passing the key to assistant and detection completions, and added a lifespan guard to fail fast when missing (uv run pytest backend/tests/test_config.py backend/tests/test_detection_service.py backend/tests/test_assistant_service.py backend/tests/test_main.py::test_lifespan_requires_llm_api_key).

## 📅 Log: 2026-02-12
- [x] **Phase 5 – Task 9:** Updated assistant tool call processing to trust the raw LiteLLM response, dispatching dict or object-based tool calls directly, added guards/logs for non-dict args, and covered object-style `list_books` calls with new tests (uv run pytest backend/tests/test_assistant_service.py).
- [x] **Phase 5 – Task 9 follow-up:** Removed single-book assistant tools; consolidated tests and tool registry around batch-only CRUD functions (make check).
- [x] **Phase 5 – Task 9 follow-up:** Registered assistant CRUD/list/duplicate tools as LLM function definitions and verified the tool registry is passed to the LLM (make check).
- [x] **Phase 5 – Task 9 follow-up:** Added batch assistant tools (`add_books`, `update_books`, `delete_books`) plus empty-title validation for add/update paths; updated allowlist defaults and tests (uv run pytest backend/tests/test_assistant_tools.py -v).
- [x] **Phase 5 – Task 9:** Added assistant tool registry/dispatch for CRUD + list + duplicate detection with allowlist coverage, handled tool-call execution, made author optional in schema + model with tool clears mapped to empty string, and logged JSON export deferral in tech debt (uv run pytest backend/tests/test_assistant_tools.py backend/tests/test_assistant_service.py backend/tests/test_enrichment.py backend/tests/test_schemas.py -v).
- [x] **Phase 5 – Task 8:** Unified and standalone library views now share the same controls (grid/list toggle with filter/sort placeholders) and the grid/list UI renders in unified mode too, fixing the shared-behavior gap for future updates.
- [x] **Phase 5 – Task 8:** Added the view selector tabs for unified/assistant/library modes, introduced the library grid with cover tiles plus list/grid toggles and filter/sort stubs, and added UI coverage for view switching (bun run test -- --run App.test.tsx).
- Added backend tests for cover downloads, verification helpers, and LLM error formatting plus improved fetch_cover coverage, and tightened the frontend verification polling interval and draft persistence/storage cleanup.

## 📅 Log: 2026-02-10
- [x] **Phase 5 – Task 7:** Cached cover downloads via async Open Library fetches with 14-day error markers, queued background cover fetches after persistence, and exposed `/covers` through an auth-gated static mount that only emits `.jpg` requests and falls back to a bundled placeholder image.
- [x] **Phase 5 – Task 6:** Added verification endpoints that emit the "Verifying details" message, background enrichment work that appends the summary + “Review or Save?” question to the saved transcript, gated the hero review CTA on `pendingDraft.isVerified`, and refreshed both backend/frontend tests so past conversations surface the tool + verification story.
- [x] **Phase 5 – Task 7:** Built cover download pipeline, async verification polling, `/covers` endpoint + placeholder guard, and resiliency for verification rehydration/state persistence and LLM error messaging.

## 📅 Log: 2026-02-09
- [x] **Phase 5 – Task 5b:** Added dedicated metadata unit tests (34 tests covering sanitize_metadata, parse_metadata, unknown-key stripping, type coercion, vocabulary scoping/deduplication), frontend test for metadata dropdown/genre-toggle/tag-add interactions, replaced all hardcoded Tailwind color classes in EditDraftModal with CSS variable styles for theme compliance, and synced FALLBACK_GENRES with backend's 21 defaults. `make check` passes (105 backend, 14 frontend).
- [x] **Test coverage tooling:** Added `make coverage` / `make coverage-baseline` targets (pytest-cov + vitest v8) with a diff script that compares current vs baseline percentages. Fixed unclosed `sqlite3` connections across all test files (wrapped with `contextlib.closing`), and configured pytest to treat `ResourceWarning` as errors so leaked connections fail tests immediately.
- [x] **Phase 5 – Tasks 4/5 finishers:** Fixed backend metadata access (`library.list_books` used dict `.get()` on `BookMetadata` Pydantic models — switched to attribute access), fixed `test_database` test to use valid Pydantic inputs for tag sanitization, and updated all 9 failing frontend tests to mock `/api/auth/me` via `stubAuthAwareFetch` and use async `findBy*` queries so the auth gate resolves before assertions. `make check` passes (70 backend, 13 frontend, lint/format green).
- [x] Built the metadata validation service (regex/coercion), added the metadata vocabulary API, and wired metadata sanitization into backend flows so status/tags/genres stay normalized before persistence.
- [x] Rebuilt the frontend into an auth-gated experience with login/signup/verify/reset/change screens, metadata-aware review modal, `fetchWithCredentials` helpers, and new hooks (`useAuth`, `useMetadataVocabulary`) driven by the sanitized vocabulary responses.

## 📅 Log: 2026-02-08
- [x] **Phase 5 – Task 5:** Enforced `require_user` across the assistant, chat, conversations, drafts, and books endpoints, scoped persistence/listing helpers to `user_id`, moved drafts/conversations into `data/users/<user_id>/*`, and verified with `uv run pytest backend/tests/test_api.py -v`, backend regression suites, and `make check`.
- [x] **Phase 5 – Task 4:** Added the auth schemas/endpoints (signup/login/verify/reset/password change/logout), Argon2 hashing/pepper helpers, session/revoke-token management, and dedicated `backend/tests/test_api.py` coverage for the flows plus CLI/security updates.
- [x] **Phase 5 – Task 3:** Added the auth data-access layer (`backend/app/services/users.py`) with normalized email lookups, session creation/listing, capped session enforcement, and verification/reset token helpers plus tests that drive the behavior (`backend/tests/test_users_service.py`, `uv run pytest backend/tests/test_users_service.py -v`).
- [x] **Phase 5 – Task 2:** Added auth config knobs (password pepper, auth TTLs, frontend base URL), introduced `backend/app/services/auth.py` with Argon2 hash/verify + token/salt generators, added `argon2-cffi`, and covered behavior with new auth/config tests.
- [x] **Phase 5 – Task 1:** Added multi-user schema primitives (`users`, `sessions`, `email_verification_tokens`, `password_reset_tokens`) and `user_id` ownership columns/indexes for images/detections/books, then updated database helper signatures (`insert_image`, `insert_detection`, `insert_books`) plus tests to enforce user-scoped writes.
- [x] **Phase 5 – Task 0:** Created the `phase-5` worktree, ran `make install` + `make check` (after a small assistant logging lint tweak), installed Bun, reran the frontend commands via `bun run lint`, `bun run test`, and `bun run dev -- --help`, swapped the Makefile/README/AGENTS references to Bun, removed the leftover `package-lock.json`/`node_modules`, and added the new `frontend/bun.lock`.

## 📅 Log: 2026-02-06
- [x] Added backend conversation detail loading + frontend hydration/selection flow, fixed the conversation rendering path so historical `null` assistant content no longer crashes the UI, and added debug logging for non-text provider replies for easier diagnosis.
- [x] Addressed PR review feedback
- [x] **Phase 4 – Task 8:** Updated onboarding/docs for the assistant-first flow (README + AGENTS), added accessibility coverage for the new-conversation action in `App.test.tsx`, and reran `make format`, `make lint`, `make test`, and `npm --prefix frontend run build` with all checks passing.
- [x] **Phase 4 – Task 7 (completion):** Finished the remaining frontend polish pass by adding accessibility labels/focus-visible states, replacing remaining hardcoded component colors with theme tokens, and introducing app-controlled tooltips with a 300ms delay while preserving existing UI behavior.
- [x] **Phase 4 – Task 7 (deeper refactor):** Extracted assistant/session orchestration from `App` into `useAssistantSession`, added stable local IDs for assistant messages/draft books, and removed index-based React keys from chat/draft list rendering.
- [x] **Phase 4 – Task 7 (verification):** Re-ran `npm --prefix frontend run lint`, `npm --prefix frontend run test`, and `npm --prefix frontend run build` with all checks passing after the refactor and tooltip updates.

## 📅 Log: 2026-02-05
- [x] **Phase 4 – Task 7 (design polish):** Continued refining the editorial chat experience by collapsing the previous hero column into the chat lane, keeping the sidebar/library columns fixed, and making the chat column span the full flex space with Markdown-rendered bubbles that carry visible borders in both themes; also tuned the gear-based theme toggle and color variables so the light palette stays readable.
- [x] **Phase 4 – Task 7 (theme polish):** Split the theme code into context/provider modules so Fast Refresh no longer complains, and wired the existing `ThemeProvider` import to the new module; ensured the sidebar gear toggles between palettes while the chat/lists share the new CSS variables.
- [x] **Phase 4 – Task 7 (verification):** Ran `make check` (backend lint/tests + frontend lint/type-check/tests/vitest) and pushed the branch to origin while opening PR #2, leaving Task 7 open for any remaining polish.

## 📅 Log: 2026-02-04
- [x] **Phase 4 - Chatbot messaging update:** Reworked the assistant turn so the text is no longer defaulted, detection only runs when requested, and a detailed system prompt drives an LLM response that decides how to reply; updated the chat UX/tests accordingly and verified with `make check`.
- [x] **Phase 4 - Task 4 (follow-up):** Renamed the `books.metadata` column, kept `notes` column separate, fed the metadata dict through `Book`, and taught `insert_books`, `/api/books`, persistence, and tests to read/write the new schema so statuses/tags stay inside the JSON blob; verified with `make check`.
- [x] **Phase 4 - Task 5 (follow-up):** Taught the React sidebar cards to use stable keys so Vitest no longer warns about duplicate children while keeping metadata-driven statuses/tags rendering intact; verification rides along with `make check`.

## 📅 Log: 2026-02-01
- [x] **Phase 4 - Task 5:** Rebuilt the assistant surface with the tool-first chat, collapsible conversation sidebar, and ephemeral edits drawer while keeping the scan form and library list intact; verified with `uv run pytest backend/tests/test_api.py -v` and `npm --prefix frontend run test -- App`.
- [x] **Phase 4 - Task 6:** Added a security middleware/tool allowlist, sanitized assistant inputs, and blockers for disallowed tool logs; verified through `uv run pytest backend/tests/test_security.py -v`, `uv run pytest backend/tests/test_api.py -v`, and `npm --prefix frontend run test -- App`.
- [x] **Phase 4 - Task 4:** Added ISBN/status/notes/tags storage via schema updates, introduced the library service with filters/update/delete helpers, and surfaced the richer data in the `/api/books` response plus the React book list; verified with `uv run pytest backend/tests/test_library_service.py -v`, `uv run pytest backend/tests/test_api.py -v`, and `npm --prefix frontend run test -- App`.
- [x] **Phase 4 - Task 3:** Built the tool-first `/api/assistant` flow that ingests multiple uploads, refreshes conversation TTLs, stores assistant drafts, and surfaces books/tool logs; verified with `uv run pytest backend/tests/test_api.py -k assistant -v` and `npm --prefix frontend run test -- App`.
- [x] **Phase 4 - Task 2:** Added server-owned conversation state with 24h TTL, helper APIs + tests for `/api/assistant`, conversation persistence, cleanup, and tool logging; verified with `uv run pytest backend/tests/test_conversations.py -v` and `uv run pytest backend/tests/test_api.py -k assistant -v`.
- [x] **Phase 4 - Task 1:** Added the enrichment PoC, verified only titled books are enriched, and added integration tests that assert specific ISBNs for the combined and title-only flows (marker keeps them optional); re-ran `make format && make lint && make test && npm --prefix frontend run build`.
- [x] **Phase 4 - Task 0:** Created the Phase 4 worktree, ran `make install && make format && make lint && make test && npm --prefix frontend run build`, and confirmed a clean baseline.

## 📅 Log: 2026-01-31
- [x] **Phase 3 - Full rerun:** Re-ran `make format`, `make lint`, `make test`, `npm --prefix frontend run build`, and `make db-init` after the latest frontend contract/structure changes.

## 📅 Log: 2026-01-29
  - [x] **Phase 3 - Verification rerun:** Repeated `make format`, `make lint`, `make test`, `npm --prefix frontend run build`, and `make db-init` after the refactor to ensure backend/frontend flow stays green.
- [x] **Phase 3 - Task 13:** Ran `make format`, `make lint`, `make test`, `npm --prefix frontend run build`, and `make db-init`; backend/frontend suites pass and the build succeeds (manual smoke run skipped in this environment).
- [x] **Phase 3 - Task 12:** Added backend/frontend-specific Makefile targets plus unified `make install`, `lint`, `format`, and `test`, and documented the new targets plus frontend dev/npm commands in the README while preserving the existing `make db-init` instructions.
- [x] **Phase 3 - Task 11:** Added editable review inputs, persist/skip buttons that POST `/api/drafts/{draft_id}/persist`, and Vitest coverage that verifies edited books reach the API and the current books list reloads from `/api/books`.
- [x] **Phase 3 - Task 10:** Added the chat + attachment scan UI that posts `/api/chat`, stores the pending draft/books, and surfaces the returned list with new Vitest coverage for the flow.
- [x] **Phase 3 - Task 9:** Built the current books list UI, wired `/api/books` fetching with loading/error states, and added a Vitest test that mocks the API response.
- [x] **Phase 3 - Task 8:** Scaffolded the frontend shell, Tailwind styling, and Vitest tooling so the React app renders a hero heading with a passing smoke test (`npm run test`).
- [x] **Phase 3 - Task 7:** Documented the backend API dev run command in the README for local server work.
- [x] **Phase 3 - Task 6:** Implemented FastAPI `/api/books`, `/api/chat`, and `/api/drafts/{id}/persist` endpoints, wired drafts/persistence, and added TestClient coverage for the new flows.
- [x] **Phase 3 - Task 5:** Added Draft/Persist schema models and tests so the FastAPI layer can rely on consistent payloads.
- [x] **Phase 3 - Task 4:** Persisted detections now return an `int` `detection_id`; the persistence test asserts the returned id matches a `detections` row while the uploaded image still lands in `uploads/`.
- [x] **Phase 3 - Task 3:** Added the draft storage service, a safety test for round-trip metadata + image persistence, and cleanup helpers so reviews can run before persisting detections.

## 📅 Log: 2026-01-28
- [x] **Phase 3 - Task 2:** Added the `database.list_books` helper with order-by-ID logic plus a regression test that exercises the new API.
- [x] **Phase 3 - Task 1:** Added `user_message` parameter to `detect_books`, updated the CLI to pass the prompt, and confirmed `backend/tests/test_detection_service.py` + `backend/tests/test_cli.py` still pass.
- [x] Phase 3 started; plan approved; worktree created; baseline verified (uv sync + make format/lint/test)

## 📅 Log: 2026-01-26
- [x] **Phase 2 - Task 10:** Verification
  - Ran `make format`, `make lint`, and `uv run pytest backend/tests -v` to prove formatting, linting, and all backend tests pass.
- [x] **Phase 2 - Task 9:** Docs & progress logging
  - README explains `make db-init`, the default `data/library.db` and `data/uploads/` paths, and the CLI env overrides; `PROGRESS.md` now mirrors the Phase 2 task list.
- [x] **Phase 2 - Task 8:** CLI persistence wiring
  - CLI now enforces an initialized DB (`make db-init`), uses the new detection signature, calls `persist_detection_success`, and prints the same titles/authors output. `backend/tests/test_cli.py` mocks `detect_books`, runs `backend_cli.main()`, and asserts the uploads/DB rows appear.
- [x] **Phase 2 - Task 7:** Detection API raw JSON
  - Updated `backend/app/services/detection.py` so `detect_books` returns `(DetectionResult, raw_json)` and expanded `backend/tests/test_detection_service.py` to assert the raw string.
- [x] **Phase 2 - Task 6:** Persistence orchestration
  - Added `backend/app/services/persistence.py` and `backend/tests/test_persistence_service.py` to copy uploaded images and insert `images`, `detections`, and `books` rows inside a single transaction.
- [x] **Phase 2 - Task 5:** Raw SQLite helpers
  - Ensured `backend/app/services/persistence.py` calls `insert_image`, `insert_detection`, and `insert_books` inside a single atomic flow, with tests returning expected rows when the DB is initialized.
- [x] **Phase 2 - Task 4:** Storage helper
  - Added `backend/app/services/storage.py` to copy images into the uploads directory; tests exercise the copy logic as part of persistence.
- [x] **Phase 2 - Task 3:** Config defaults
  - Created `backend/app/config.py` with `CHROLLO_DB_PATH`/`CHROLLO_UPLOADS_DIR` defaults plus overrides and updated `backend/tests/test_config.py` to prove the env-var logic.
- [x] **Phase 2 - Task 2:** Manual DB init workflow
  - Introduced `make db-init`, wired the README instructions, and taught the CLI/doc process how to bootstrap `data/library.db` before any persistence work runs.
- [x] **Phase 2 - Task 1:** SQLite schema & raw SQL helpers
  - Added `backend/sql/schema.sql`, `backend/app/database.py`, and `backend/tests/test_database.py` so the image/detection/book tables exist and helper functions insert/query rows against them.

## 📅 Log: 2026-01-25
- [x] **Phase 1 - Task 5:** CLI Tool
  - Added `backend/cli.py` and `backend/tests/test_cli.py`, plus README instructions using `uv run python -m backend.cli`.
- [x] **Phase 1 - Task 4:** LLM Detection Service
  - Implemented `detect_books` with the LiteLLM completion call plus schema parsing and mocked tests.
- [x] **Phase 1 - Task 3:** Image Encoding Logic
  - Added `backend/app/services/detection.py` with `encode_image` and tests.

## 📅 Log: 2026-01-24
- [x] **Phase 1 - Task 2:** Data Schema Validation
  - Implemented Pydantic models for `Book` and `DetectionResult` with TDD coverage.
- [x] **Phase 1 - Task 1:** Scaffolding and Environment
  - Set up `uv` tooling, `pyproject.toml`, and `ruff`/`pytest` configuration.

---

## 🗺️ Roadmap Overview

### [x] Phase 1: Core CLI Prototype
- [x] Task 1: Scaffolding and Environment
- [x] Task 2: Data Schema Validation
- [x] Task 3: Image Encoding Logic
- [x] Task 4: LLM Detection Service
- [x] Task 5: CLI Tool

### [x] Phase 2: Persistence Layer
- [x] Task 1: SQLite Schema & raw SQL operations
- [x] Task 2: Manual DB initialization workflow
- [x] Task 3: Config defaults
- [x] Task 4: Storage helper
- [x] Task 5: Raw SQLite helpers
- [x] Task 6: Persistence orchestration + image copy transaction
- [x] Task 7: Detection API returns raw JSON
- [x] Task 8: CLI persistence wiring
- [x] Task 9: Docs & progress logging
- [x] Task 10: Verification

### [ ] Phase 3: Agentic Interface & Rough UI
- [x] Task 0: Worktree + baseline + Phase 3 kickoff
- [x] Task 1: Allow dynamic user input in detection requests
- [x] Task 2: Add DB read helper for "current books" list
- [x] Task 3: Add draft service (review-before-persist)
- [x] Task 4: Return detection_id from persistence service
- [x] Task 5: Add API schemas for drafts & persist
- [x] Task 6: Implement FastAPI endpoints for drafts + books
- [x] Task 7: Document backend dev run command
- [x] Task 8: Scaffold frontend app & test tooling
- [x] Task 9: Current books list UI
- [x] Task 10: Chat + attachment scan (draft)
- [x] Task 11: Review + persist UI
- [x] Task 12: Unified Makefile & README for frontend
- [x] Task 13: Full verification pass

### [x] Phase 4: Verification & Polished UI
- [x] Task 0: Worktree + baseline verification
- [x] Task 1: PoC for enrichment + ISBN detection
- [x] Task 2: Conversation state + TTL enforcement
- [x] Task 3: Tool-first assistant + multi-image ingestion
- [x] Task 4: Library CRUD + statuses/tags/notes
- [x] Task 5: Frontend UX overhaul + ephemeral edit surface
- [x] Task 6: Security guardrails + tool allowlist
- [x] Task 7: Design review + polish
- [x] Task 8: Testing, docs, and onboarding notes

### [x] Phase 5: Multi-User & Security
- [x] Task 0: Worktree setup + Bun migration
- [x] Task 1: Multi-user tables + user_id ownership columns
- [x] Task 2: Auth config + Argon2 hashing helpers
- [x] Task 3: Auth DAL (users/sessions/tokens)
- [x] Task 4: Auth API endpoints + schemas
- [x] Task 4b: Frontend auth screens (minimal)
- [x] Task 4c: Frontend auth screens (polish)
- [x] Task 5: Require auth and scope data by user
- [x] Task 5b: Strict metadata rules + UI options
- [x] Task 6: Verification flow + enrichment status messaging
- [x] Task 7: Cover download pipeline + `/covers` static serving
- [x] Task 8: UI view selector and library tiles
- [x] Task 9: Assistant tool expansion (CRUD). Duplicates - abandoned. Export - deferred.
- [x] Task 10: Resizable split view for unified view
- [x] Task 11: Library Edit Mode (inline editing, bulk operations, add/delete)
