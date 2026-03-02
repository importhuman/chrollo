import os

import pytest

os.environ.setdefault("LLM_API_KEY", "test-chrollo-api-key")


@pytest.fixture(autouse=True)
def _normalize_test_env(monkeypatch):
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.setenv("SECURE_COOKIES", "false")
