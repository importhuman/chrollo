# Chrollo Project Progress

**Current Status:** Phase 1 (Core CLI Prototype)
**Overall Completion:** ~10%

---

## 📅 Log: 2026-01-27
- [x] **Phase 2 - Task 6:** Persistence orchestration
  - Added `backend/app/services/persistence.py` plus `backend/tests/test_persistence_service.py` to copy uploaded images and insert the corresponding `images/detections/books` rows inside one transaction.
- [x] **Phase 2 - Task 7:** Detection API raw JSON
  - Updated `backend/app/services/detection.py` so `detect_books` returns `(DetectionResult, raw_json)` and expanded `backend/tests/test_detection_service.py` to verify the raw string.
- [x] **Phase 2 - Task 8:** CLI persistence wiring
  - Updated `backend/cli.py` to enforce an initialized DB, call the new detection API, and persist results through `persist_detection_success` while keeping the existing output.
  - Added a CLI test that supplies schema/env overrides, mocks `detect_books`, runs `backend_cli.main()`, and asserts the DB rows and CLI output remain correct.
- [x] **Phase 2 - Task 9:** Docs & progress logging
  - Extended `README.md` to include the `make db-init` step and explain the database/uploads defaults plus override env vars.
  - Confirmed Progress.md now reflects each completed Phase 2 task and the roadmap has Task 9 pending until this update.

## 📅 Log: 2026-01-26
- [x] **Phase 1 - Task 4:** LLM Detection Service
  - Implemented `detect_books` with the LiteLLM completion call plus schema parsing in `backend/app/services/detection.py`.
  - Added `backend/tests/test_detection_service.py` coverage that mocks `completion` and verifies the parsed result.
- [x] **Phase 1 - Task 5:** CLI Tool
  - Added `backend/cli.py` and `backend/tests/test_cli.py` to expose the detection flow via a CLI and smoke test the usage output.
  - Documented CLI usage in `README.md` with the exact `uv run python backend/cli.py <path>` command to run from the repo root.
- [x] **Phase 2 - Task 1:** SQLite schema & validation test
  - Added `backend/sql/schema.sql` defining `images`, `detections`, and `books` plus indexes.
  - Added `backend/tests/test_schema_sql.py` that executes the schema and asserts all tables exist.
- [x] **Phase 2 - Task 2:** Manual DB initialization workflow
  - Added `Makefile` target `db-init`, `data` directory ignores, and a CLI test that fails until the schema exists.
  - Updated `.gitignore` to keep local DB/uploads out of version control.
- [x] **Phase 2 - Task 3:** Config defaults
  - Added `backend/app/config.py` with env overrides for `CHROLLO_DB_PATH`/`CHROLLO_UPLOADS_DIR` and tests.
- [x] **Phase 2 - Task 4:** Storage helper
  - Added `backend/app/services/storage.py` and `backend/tests/test_storage_service.py` to copy uploads into `data/uploads`.
- [x] **Phase 2 - Task 5:** Raw SQLite helpers
  - Added `backend/app/database.py` with connection/check helpers plus insert functions and `backend/tests/test_database.py`.

## 📅 Log: 2026-01-25
- [x] **Phase 1 - Task 3:** Image Encoding Logic
  - Added `backend/app/services/detection.py` with `encode_image`.
  - Added `backend/tests/test_detection_service.py` and confirmed it passes via `uv run pytest backend/tests/test_detection_service.py -v`.

## 📅 Log: 2026-01-24
- [x] **Phase 1 - Task 1:** Scaffolding and Environment
  - Set up `uv` project, `pyproject.toml`, and `.venv`.
  - Configured `ruff` and `pytest` paths.
- [x] **Phase 1 - Task 2:** Data Schema Validation
  - Implemented Pydantic models for `Book` and `DetectionResult`.
  - Verified via TDD in `backend/tests/test_schemas.py`.

---

## 🗺️ Roadmap Overview

### [x] Phase 1: Core CLI Prototype
- [x] Task 1: Scaffolding and Environment
- [x] Task 2: Data Schema Validation
- [x] Task 3: Image Encoding Logic
- [x] Task 4: LLM Detection Service
- [x] Task 5: CLI Tool

### [ ] Phase 2: Persistence Layer
- [x] Task 1: SQLite schema & validation test
- [x] Task 2: Manual DB initialization workflow
- [x] Task 3: Config defaults
- [x] Task 4: Storage helper
- [x] Task 5: Raw SQLite helpers
- [x] Task 6: Persistence orchestration + image copy transaction
- [x] Task 7: Detection API returns raw JSON
- [x] Task 8: CLI persistence wiring
- [ ] Task 9: Docs & progress logging
- [ ] Task 9: Docs & progress logging


### [ ] Phase 3: Agentic Interface & Rough UI
- [ ] React chat interface & image attachments

### [ ] Phase 4: Verification & Polished UI
- [ ] External API enrichment & status indicators

### [ ] Phase 5: Multi-User & Security
- [ ] Auth & User-isolated data
