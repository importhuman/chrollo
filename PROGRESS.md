# Chrollo Project Progress

**Current Status:** Phase 2 (Persistence Layer)
**Overall Completion:** ~50%

---

## 📅 Log: 2026-01-26
- [x] **Phase 2 - Task 1:** SQLite schema & raw SQL helpers
  - Added `backend/sql/schema.sql`, `backend/app/database.py`, and `backend/tests/test_database.py` so the image/detection/book tables exist and helper functions insert/query rows against them.
- [x] **Phase 2 - Task 2:** Manual DB init workflow
  - Introduced `make db-init`, wired the README instructions, and taught the CLI/doc process how to bootstrap `data/library.db` before any persistence work runs.
- [x] **Phase 2 - Task 3:** Config defaults
  - Created `backend/app/config.py` with `CHROLLO_DB_PATH`/`CHROLLO_UPLOADS_DIR` defaults plus overrides and updated `backend/tests/test_config.py` to prove the env-var logic.
- [x] **Phase 2 - Task 4:** Storage helper
  - Added `backend/app/services/storage.py` to copy images into the uploads directory; tests exercise the copy logic as part of persistence.
- [x] **Phase 2 - Task 5:** Raw SQLite helpers
  - Ensured `backend/app/services/persistence.py` calls `insert_image`, `insert_detection`, and `insert_books` inside a single atomic flow, with tests returning expected rows when the DB is initialized.
- [x] **Phase 2 - Task 6:** Persistence orchestration
  - Added `backend/app/services/persistence.py` and `backend/tests/test_persistence_service.py` to copy uploaded images and insert `images`, `detections`, and `books` rows inside a single transaction.
- [x] **Phase 2 - Task 7:** Detection API raw JSON
  - Updated `backend/app/services/detection.py` so `detect_books` returns `(DetectionResult, raw_json)` and expanded `backend/tests/test_detection_service.py` to assert the raw string.
- [x] **Phase 2 - Task 8:** CLI persistence wiring
  - CLI now enforces an initialized DB (`make db-init`), uses the new detection signature, calls `persist_detection_success`, and prints the same titles/authors output. `backend/tests/test_cli.py` mocks `detect_books`, runs `backend_cli.main()`, and asserts the uploads/DB rows appear.
- [x] **Phase 2 - Task 9:** Docs & progress logging
  - README explains `make db-init`, the default `data/library.db` and `data/uploads/` paths, and the CLI env overrides; `PROGRESS.md` now mirrors the Phase 2 task list.
- [x] **Phase 2 - Task 10:** Verification
  - Ran `make format`, `make lint`, and `uv run pytest backend/tests -v` to prove formatting, linting, and all backend tests pass.

## 📅 Log: 2026-01-25
- [x] **Phase 1 - Task 3:** Image Encoding Logic
  - Added `backend/app/services/detection.py` with `encode_image` and tests.
- [x] **Phase 1 - Task 4:** LLM Detection Service
  - Implemented `detect_books` with the LiteLLM completion call plus schema parsing and mocked tests.
- [x] **Phase 1 - Task 5:** CLI Tool
  - Added `backend/cli.py` and `backend/tests/test_cli.py`, plus README instructions using `uv run python -m backend.cli`.

## 📅 Log: 2026-01-24
- [x] **Phase 1 - Task 1:** Scaffolding and Environment
  - Set up `uv` tooling, `pyproject.toml`, and `ruff`/`pytest` configuration.
- [x] **Phase 1 - Task 2:** Data Schema Validation
  - Implemented Pydantic models for `Book` and `DetectionResult` with TDD coverage.

## 📅 Log: 2026-01-29
- [ ] **Phase 3 - Task 5:** Add API schemas for draft and persistence
  - Wrote new schema tests covering `DraftResponse`, `PersistDraftRequest`, and `PersistDraftResponse`, then implemented the corresponding models.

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
- [ ] Task 1: React chat interface & image attachments
- [ ] Task 2: Current books list UI
- [ ] Task 3: Review panel edits
- [ ] Task 4: Persisted books filter
- [x] Task 5: Add API schemas for draft and persistence
- [ ] Task 6: FastAPI endpoints & draft pipeline
- [ ] Task 7: Backend dev run command

### [ ] Phase 4: Verification & Polished UI
- [ ] External API enrichment & status indicators

### [ ] Phase 5: Multi-User & Security
- [ ] Auth & User-isolated data


