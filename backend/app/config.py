from __future__ import annotations

import os
import sys
from pathlib import Path

DEFAULT_DB_PATH = Path("data/library.db")
DEFAULT_UPLOADS_DIR = Path("data/uploads")
DEFAULT_ALLOWED_TOOLS = (
    "add_books",
    "update_books",
    "delete_books",
    "list_books",
)
DEFAULT_CONVERSATIONS_DIR = Path("data/conversations")
DEFAULT_CONVERSATION_TTL_SECONDS = 24 * 60 * 60
DEFAULT_ASSISTANT_MODEL = "gemini/gemini-3-flash-preview"
DEFAULT_COVERS_DIR = Path("data/covers")
DEFAULT_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7
DEFAULT_VERIFICATION_TTL_SECONDS = 60 * 60 * 24
DEFAULT_RESET_TTL_SECONDS = 60 * 30
DEFAULT_FRONTEND_BASE_URL = "http://localhost:5173"
DEFAULT_SECURE_COOKIES = False
DEFAULT_LOG_LEVEL = "INFO"


def _load_env_file() -> None:
    if os.environ.get("PYTEST_CURRENT_TEST") or "pytest" in sys.modules:
        return
    env_path = Path(__file__).resolve().parents[2] / ".env"
    if not env_path.exists():
        return
    for line in env_path.read_text(encoding="utf-8").splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            continue
        key, value = stripped.split("=", 1)
        key = key.strip()
        if not key or key in os.environ:
            continue
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in {'"', "'"}:
            value = value[1:-1]
        os.environ[key] = value


_load_env_file()


def get_db_path() -> str:
    return os.environ.get("DB_PATH", str(DEFAULT_DB_PATH))


def get_uploads_dir() -> str:
    return os.environ.get("UPLOADS_DIR", str(DEFAULT_UPLOADS_DIR))


def get_conversations_dir() -> str:
    return os.environ.get("CONVERSATIONS_DIR", str(DEFAULT_CONVERSATIONS_DIR))


def get_conversation_ttl_seconds() -> int:
    try:
        return int(
            os.environ.get(
                "CONVERSATION_TTL_SECONDS",
                str(DEFAULT_CONVERSATION_TTL_SECONDS),
            )
        )
    except ValueError:  # pragma: no cover - defensive
        return DEFAULT_CONVERSATION_TTL_SECONDS


def _int_env(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, str(default)))
    except ValueError:  # pragma: no cover - defensive
        return default


def get_password_pepper() -> str:
    """Return the password pepper. Raises RuntimeError if not set."""
    value = os.environ.get("PASSWORD_PEPPER", "")
    if not value:
        raise RuntimeError("PASSWORD_PEPPER must be set in the environment. ")
    return value


def get_llm_api_key() -> str:
    """Return the API key for hosted LLM."""
    return os.environ.get("LLM_API_KEY", "")


def get_image_model() -> str:
    """Return the model override for image detection."""
    return os.environ.get("IMAGE_MODEL", "")


def get_image_model_key() -> str:
    """Return the API key override for image detection."""
    return os.environ.get("IMAGE_MODEL_KEY", "")


def get_local_llm_url() -> str:
    """Return the base URL for local LLM (e.g., http://localhost:11434)."""
    return os.environ.get("LOCAL_LLM_URL", "").strip()


def get_session_ttl_seconds() -> int:
    return _int_env("SESSION_TTL_SECONDS", DEFAULT_SESSION_TTL_SECONDS)


def get_verification_ttl_seconds() -> int:
    return _int_env(
        "VERIFICATION_TTL_SECONDS",
        DEFAULT_VERIFICATION_TTL_SECONDS,
    )


def get_reset_ttl_seconds() -> int:
    return _int_env("RESET_TTL_SECONDS", DEFAULT_RESET_TTL_SECONDS)


def get_frontend_base_url() -> str:
    return os.environ.get("FRONTEND_BASE_URL", DEFAULT_FRONTEND_BASE_URL)


def get_allowed_tools() -> set[str]:
    raw = os.environ.get("ALLOWED_TOOLS")
    if not raw:
        return set(DEFAULT_ALLOWED_TOOLS)
    return {tool.strip() for tool in raw.split(",") if tool.strip()}


def get_assistant_model() -> str:
    return os.environ.get("ASSISTANT_MODEL", DEFAULT_ASSISTANT_MODEL)


def get_covers_dir() -> str:
    return os.environ.get("COVERS_DIR", str(DEFAULT_COVERS_DIR))


def get_secure_cookies() -> bool:
    raw = os.environ.get("SECURE_COOKIES")
    if raw is not None:
        return raw.strip().lower() in {"1", "true", "yes"}
    env = os.environ.get("APP_ENV", "").lower()
    return env == "production" or DEFAULT_SECURE_COOKIES


def get_auth_mode() -> str:
    raw = os.environ.get("AUTH_MODE", "disabled")
    normalized = raw.strip().lower()
    return "enabled" if normalized == "enabled" else "disabled"


def get_auth_verification_required() -> bool:
    raw = os.environ.get("AUTH_VERIFICATION_REQUIRED")
    if raw is None:
        return False
    return raw.strip().lower() in {"1", "true", "yes"}


def get_log_level() -> str:
    raw = os.environ.get("LOG_LEVEL", DEFAULT_LOG_LEVEL)
    normalized = raw.strip().upper()
    return normalized or DEFAULT_LOG_LEVEL
