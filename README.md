# Chrollo

## Project automation

The Makefile now orchestrates both layers while keeping the existing workflow intact:

- `make install` runs `backend-install` followed by `frontend-install` so both environments stay in sync.
- `make lint` and `make format` delegate to `backend-lint`/`backend-format` and `frontend-lint`/`frontend-format` respectively, so a single command exercises every surface.
- `make test` depends on `backend-test` and `frontend-test` so the backend pytest suite and any frontend Vitest suite run together.
- Per-layer targets (`make backend-install`, `backend-lint`, `backend-format`, `backend-test`, and `make frontend-install`, `frontend-lint`, `frontend-format`, `frontend-test`) exist for quicker iteration when you only need one side.

### Backend-specific targets

- `make backend-install` runs `uv sync` so the pinned interpreter and dependencies stay current.
- `make backend-lint` runs `uvx ruff check --fix backend` to lint and fix backend files.
- `make backend-format` runs `uvx ruff format backend`.
- `make backend-test` runs `uv run pytest backend/tests -v`.
- `make backend-test-integration` runs `OPENLIBRARY_NETWORK=1 uv run pytest backend/tests/test_enrichment_integration.py -v` so the optional live OpenLibrary verification stays tied to the Makefile.

### Frontend-specific targets

- `make frontend-install` runs `npm --prefix frontend install` when the directory exists, or skips with a message otherwise.
- `make frontend-lint` runs `npm --prefix frontend run lint` so ESLint already participates in `make lint`.
- `make frontend-format` is still a placeholder until a formatter (e.g., Prettier) is wired in, and it reminds you to update the target when that happens.
- `make frontend-test` runs `npm --prefix frontend run test` if the directory exists.

## Running the CLI

1. Install dependencies and keep the virtual environment in sync:
   ```bash
   uv sync
   ```
2. Initialize the SQLite database (only required once per machine):
   ```bash
   make db-init
   ```
   This creates `data/library.db` and the uploads directory under `data/uploads/`. The schema is defined in `backend/sql/schema.sql` to match the expectations of the CLI.
3. Run the CLI through `uv` so it uses the pinned interpreter and dependencies:
   ```bash
   uv run python -m backend.cli <path-to-image>
   ```
   The tool prints a progress message, lists the detected books, and exits with status `0` on success or `1` on failure. You can override the database and uploads paths with `CHROLLO_DB_PATH` and `CHROLLO_UPLOADS_DIR` if needed.
4. To see the usage message without an image, run the CLI without arguments:
   ```bash
   uv run python -m backend.cli
   ```
   It will output the `Usage:` line and exit with a non-zero status.

## Inspecting the SQLite database

1. If you used the default setup, the database lives at `data/library.db`. Point the `sqlite3` CLI (or others, like `litecli`) at it (or override `CHROLLO_DB_PATH` to inspect another file):
   ```bash
   sqlite3 data/library.db
   ```
2. Inside the SQLite shell you can list the tables that the persistence layer expects:
   ```sql
   .tables
   ```
   or run explicit queries like
   ```sql
   SELECT name FROM sqlite_master WHERE type='table';
   ```
3. Query the persisted records to prove the inserts work:
   ```sql
   SELECT COUNT(*) FROM images;
   SELECT COUNT(*) FROM detections;
   SELECT COUNT(*) FROM books;
   ```
   Exit the shell with `.quit` when you are done.

## Running the backend API during development

Use `uv` to run the FastAPI app with reload enabled on port 8000 so the frontend can proxy `/api` during development:

```bash
uv run uvicorn backend.app.main:app --reload --port 8000
```

## Running the frontend during development

The React/Vite frontend lives under `frontend/`. Once the directory is populated, the Makefile targets and npm scripts work together:

- Run `npm --prefix frontend install` or `make frontend-install` to install the frontend dependencies.
- Start Vite with `npm --prefix frontend run dev` (it defaults to `http://localhost:5173` and should proxy `/api` to the backend).
- Use `npm --prefix frontend run test` (or `make frontend-test`) to exercise the Vitest suite.
- `npm --prefix frontend run lint` and `npm --prefix frontend run format` are available once ESLint/Prettier are configured; the Makefile placeholders remind you to wire them in.

Frontend commands mirror the Makefile targets, so `make install`/`make test` already cover the npm workflows when the directory exists.
