from __future__ import annotations

import os
from pathlib import Path

DEFAULT_DB_PATH = Path("data/library.db")
DEFAULT_UPLOADS_DIR = Path("data/uploads")
DEFAULT_CONVERSATIONS_DIR = Path("data/conversations")
DEFAULT_CONVERSATION_TTL_SECONDS = 24 * 60 * 60


def get_db_path() -> str:
    return os.environ.get("CHROLLO_DB_PATH", str(DEFAULT_DB_PATH))


def get_uploads_dir() -> str:
    return os.environ.get("CHROLLO_UPLOADS_DIR", str(DEFAULT_UPLOADS_DIR))


def get_conversations_dir() -> str:
    return os.environ.get("CHROLLO_CONVERSATIONS_DIR", str(DEFAULT_CONVERSATIONS_DIR))


def get_conversation_ttl_seconds() -> int:
    try:
        return int(
            os.environ.get(
                "CHROLLO_CONVERSATION_TTL_SECONDS",
                str(DEFAULT_CONVERSATION_TTL_SECONDS),
            )
        )
    except ValueError:  # pragma: no cover - defensive
        return DEFAULT_CONVERSATION_TTL_SECONDS
