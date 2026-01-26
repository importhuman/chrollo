import os

from backend.app import config


def test_config_defaults(monkeypatch):
    monkeypatch.delenv("CHROLLO_DB_PATH", raising=False)
    monkeypatch.delenv("CHROLLO_UPLOADS_DIR", raising=False)

    assert config.get_db_path() == "data/library.db"
    assert config.get_uploads_dir() == "data/uploads"


def test_config_overrides(monkeypatch):
    monkeypatch.setenv("CHROLLO_DB_PATH", "/tmp/lib.db")
    monkeypatch.setenv("CHROLLO_UPLOADS_DIR", "/tmp/uploads")

    assert config.get_db_path() == "/tmp/lib.db"
    assert config.get_uploads_dir() == "/tmp/uploads"
