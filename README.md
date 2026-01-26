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
