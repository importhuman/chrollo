import pytest

import pytest

from backend.app import config


def test_config_defaults(monkeypatch):
    monkeypatch.delenv("CHROLLO_DB_PATH", raising=False)
    monkeypatch.delenv("CHROLLO_UPLOADS_DIR", raising=False)
    monkeypatch.delenv("CHROLLO_PASSWORD_PEPPER", raising=False)
    monkeypatch.delenv("CHROLLO_SESSION_TTL_SECONDS", raising=False)
    monkeypatch.delenv("CHROLLO_VERIFICATION_TTL_SECONDS", raising=False)
    monkeypatch.delenv("CHROLLO_RESET_TTL_SECONDS", raising=False)
    monkeypatch.delenv("CHROLLO_FRONTEND_BASE_URL", raising=False)

    assert config.get_db_path() == "data/library.db"
    assert config.get_uploads_dir() == "data/uploads"
    assert config.get_session_ttl_seconds() == 7 * 24 * 60 * 60
    assert config.get_verification_ttl_seconds() == 24 * 60 * 60
    assert config.get_reset_ttl_seconds() == 30 * 60
    assert config.get_frontend_base_url() == "http://localhost:5173"


def test_password_pepper_raises_when_missing(monkeypatch):
    monkeypatch.delenv("CHROLLO_PASSWORD_PEPPER", raising=False)
    with pytest.raises(RuntimeError, match="CHROLLO_PASSWORD_PEPPER"):
        config.get_password_pepper()


def test_llm_api_key_requires_env(monkeypatch):
    monkeypatch.delenv("CHROLLO_API_KEY", raising=False)
    with pytest.raises(RuntimeError, match="CHROLLO_API_KEY"):
        config.get_llm_api_key()


def test_config_overrides(monkeypatch):
    monkeypatch.setenv("CHROLLO_DB_PATH", "/tmp/lib.db")
    monkeypatch.setenv("CHROLLO_UPLOADS_DIR", "/tmp/uploads")
    monkeypatch.setenv("CHROLLO_PASSWORD_PEPPER", "pepper")
    monkeypatch.setenv("CHROLLO_SESSION_TTL_SECONDS", "60")
    monkeypatch.setenv("CHROLLO_VERIFICATION_TTL_SECONDS", "120")
    monkeypatch.setenv("CHROLLO_RESET_TTL_SECONDS", "180")
    monkeypatch.setenv("CHROLLO_FRONTEND_BASE_URL", "https://example.com")

    assert config.get_db_path() == "/tmp/lib.db"
    assert config.get_uploads_dir() == "/tmp/uploads"
    assert config.get_password_pepper() == "pepper"
    assert config.get_session_ttl_seconds() == 60
    assert config.get_verification_ttl_seconds() == 120
    assert config.get_reset_ttl_seconds() == 180
    assert config.get_frontend_base_url() == "https://example.com"


def test_log_level_default(monkeypatch):
    monkeypatch.delenv("CHROLLO_LOG_LEVEL", raising=False)
    assert config.get_log_level() == "INFO"


def test_log_level_override(monkeypatch):
    monkeypatch.setenv("CHROLLO_LOG_LEVEL", "debug")
    assert config.get_log_level() == "DEBUG"
