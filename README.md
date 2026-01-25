# Chrollo

## Running the CLI

1. Install dependencies and keep the virtual environment in sync:
   ```bash
   uv sync
   ```
2. Run the CLI through `uv` so it uses the pinned interpreter and dependencies:
   ```bash
   uv run python -m backend.cli <path-to-image>
   ```
   The tool prints a progress message, lists the detected books, and exits with status `0` on success or `1` on failure.
3. To see the usage message without an image, run the CLI without arguments:
   ```bash
   uv run python -m backend.cli
   ```
   It will output the `Usage:` line and exit with a non-zero status.
