import importlib
import os
import sys
from pathlib import Path

import pytest

from backend.app import config


def test_config_defaults(monkeypatch):
    monkeypatch.delenv("DB_PATH", raising=False)
    monkeypatch.delenv("UPLOADS_DIR", raising=False)
    monkeypatch.delenv("PASSWORD_PEPPER", raising=False)
    monkeypatch.delenv("SESSION_TTL_SECONDS", raising=False)
    monkeypatch.delenv("VERIFICATION_TTL_SECONDS", raising=False)
    monkeypatch.delenv("RESET_TTL_SECONDS", raising=False)
    monkeypatch.delenv("FRONTEND_BASE_URL", raising=False)

    assert config.get_db_path() == "data/library.db"
    assert config.get_uploads_dir() == "data/uploads"
    assert config.get_session_ttl_seconds() == 7 * 24 * 60 * 60
    assert config.get_verification_ttl_seconds() == 24 * 60 * 60
    assert config.get_reset_ttl_seconds() == 30 * 60
    assert config.get_frontend_base_url() == "http://localhost:5173"


def test_password_pepper_raises_when_missing(monkeypatch):
    monkeypatch.delenv("PASSWORD_PEPPER", raising=False)
    with pytest.raises(RuntimeError, match="PASSWORD_PEPPER"):
        config.get_password_pepper()


def test_llm_api_key_returns_empty_when_not_set(monkeypatch):
    monkeypatch.delenv("LLM_API_KEY", raising=False)
    assert config.get_llm_api_key() == ""


def test_config_overrides(monkeypatch):
    monkeypatch.setenv("DB_PATH", "/tmp/lib.db")
    monkeypatch.setenv("UPLOADS_DIR", "/tmp/uploads")
    monkeypatch.setenv("PASSWORD_PEPPER", "pepper")
    monkeypatch.setenv("SESSION_TTL_SECONDS", "60")
    monkeypatch.setenv("VERIFICATION_TTL_SECONDS", "120")
    monkeypatch.setenv("RESET_TTL_SECONDS", "180")
    monkeypatch.setenv("FRONTEND_BASE_URL", "https://example.com")

    assert config.get_db_path() == "/tmp/lib.db"
    assert config.get_uploads_dir() == "/tmp/uploads"
    assert config.get_password_pepper() == "pepper"
    assert config.get_session_ttl_seconds() == 60
    assert config.get_verification_ttl_seconds() == 120
    assert config.get_reset_ttl_seconds() == 180
    assert config.get_frontend_base_url() == "https://example.com"


def test_log_level_default(monkeypatch):
    monkeypatch.delenv("LOG_LEVEL", raising=False)
    assert config.get_log_level() == "INFO"


def test_log_level_override(monkeypatch):
    monkeypatch.setenv("LOG_LEVEL", "debug")
    assert config.get_log_level() == "DEBUG"


def test_env_var_mapping(monkeypatch):
    monkeypatch.setenv("DB_PATH", "/tmp/lib.db")
    monkeypatch.setenv("UPLOADS_DIR", "/tmp/uploads")
    monkeypatch.setenv("LLM_API_KEY", "key")
    assert config.get_db_path() == "/tmp/lib.db"
    assert config.get_uploads_dir() == "/tmp/uploads"
    assert config.get_llm_api_key() == "key"


def test_auth_mode_defaults(monkeypatch):
    monkeypatch.delenv("AUTH_MODE", raising=False)
    monkeypatch.delenv("AUTH_VERIFICATION_REQUIRED", raising=False)
    assert config.get_auth_mode() == "disabled"
    assert config.get_auth_verification_required() is False


def test_env_file_loaded_from_repo_root(monkeypatch):
    repo_root = Path(__file__).resolve().parents[2]
    env_path = repo_root / ".env"
    keys = ["DB_PATH", "LLM_API_KEY", "PYTEST_CURRENT_TEST"]
    original_env = {key: os.environ.get(key) for key in keys}
    original_content = env_path.read_text(encoding="utf-8") if env_path.exists() else None
    original_pytest_module = sys.modules.pop("pytest", None)

    for key in keys:
        os.environ.pop(key, None)

    try:
        env_path.write_text("DB_PATH=/tmp/from-env\nLLM_API_KEY=from-env\n", encoding="utf-8")
        os.environ.pop("PYTEST_CURRENT_TEST", None)
        importlib.reload(config)
        assert config.get_db_path() == "/tmp/from-env"
        assert config.get_llm_api_key() == "from-env"
    finally:
        if original_content is None:
            env_path.unlink(missing_ok=True)
        else:
            env_path.write_text(original_content, encoding="utf-8")
        if original_pytest_module is not None:
            sys.modules["pytest"] = original_pytest_module
        for key, value in original_env.items():
            if value is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = value
        importlib.reload(config)


def test_env_file_ignored_during_tests(monkeypatch):
    repo_root = Path(__file__).resolve().parents[2]
    env_path = repo_root / ".env"
    keys = ["DB_PATH", "LLM_API_KEY", "PYTEST_CURRENT_TEST"]
    original_env = {key: os.environ.get(key) for key in keys}
    original_content = env_path.read_text(encoding="utf-8") if env_path.exists() else None

    for key in keys:
        os.environ.pop(key, None)

    try:
        env_path.write_text("DB_PATH=/tmp/from-env\nLLM_API_KEY=from-env\n", encoding="utf-8")
        os.environ["PYTEST_CURRENT_TEST"] = "1"
        importlib.reload(config)
        assert config.get_db_path() == "data/library.db"
        assert config.get_llm_api_key() == ""
    finally:
        if original_content is None:
            env_path.unlink(missing_ok=True)
        else:
            env_path.write_text(original_content, encoding="utf-8")
        for key, value in original_env.items():
            if value is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = value
        importlib.reload(config)


def test_env_file_ignored_when_pytest_loaded(monkeypatch):
    repo_root = Path(__file__).resolve().parents[2]
    env_path = repo_root / ".env"
    keys = ["DB_PATH", "LLM_API_KEY", "PYTEST_CURRENT_TEST"]
    original_env = {key: os.environ.get(key) for key in keys}
    original_content = env_path.read_text(encoding="utf-8") if env_path.exists() else None

    for key in keys:
        os.environ.pop(key, None)

    try:
        env_path.write_text("DB_PATH=/tmp/from-env\nLLM_API_KEY=from-env\n", encoding="utf-8")
        importlib.reload(config)
        assert config.get_db_path() == "data/library.db"
        assert config.get_llm_api_key() == ""
    finally:
        if original_content is None:
            env_path.unlink(missing_ok=True)
        else:
            env_path.write_text(original_content, encoding="utf-8")
        for key, value in original_env.items():
            if value is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = value
        importlib.reload(config)
