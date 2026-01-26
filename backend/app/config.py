from __future__ import annotations

import os
from pathlib import Path


DEFAULT_DB_PATH = Path("data/library.db")
DEFAULT_UPLOADS_DIR = Path("data/uploads")


def get_db_path() -> str:
    return os.environ.get("CHROLLO_DB_PATH", str(DEFAULT_DB_PATH))


def get_uploads_dir() -> str:
    return os.environ.get("CHROLLO_UPLOADS_DIR", str(DEFAULT_UPLOADS_DIR))
