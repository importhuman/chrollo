# Chrollo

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
