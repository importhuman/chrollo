import sqlite3
import uuid
from contextlib import closing
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from backend.app import config
from backend.app.main import create_app
from backend.app.services.conversations import ConversationState


def _init_db(path: Path) -> Path:
    db_path = path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)
    return db_path


@pytest.fixture
def api_client(tmp_path, monkeypatch):
    db_path = _init_db(tmp_path)
    uploads_dir = tmp_path / "uploads"
    uploads_dir.mkdir()
    drafts_dir = tmp_path / "drafts"
    drafts_dir.mkdir()
    conversations_dir = tmp_path / "conversations"
    conversations_dir.mkdir()

    monkeypatch.setattr(config, "get_db_path", lambda: str(db_path))
    monkeypatch.setattr(config, "get_uploads_dir", lambda: str(uploads_dir))
    monkeypatch.setattr(config, "get_conversations_dir", lambda: str(conversations_dir))
    monkeypatch.setattr(config, "get_conversation_ttl_seconds", lambda: 86400)
    monkeypatch.setattr(config, "get_password_pepper", lambda: "test-pepper")
    monkeypatch.setattr(config, "get_auth_mode", lambda: "enabled")
    monkeypatch.setattr(config, "get_auth_verification_required", lambda: True)
    user_data_root = tmp_path / "users"
    user_data_root.mkdir(parents=True, exist_ok=True)
    monkeypatch.setattr("backend.app.main.USER_DATA_ROOT", user_data_root)

    client = TestClient(create_app())
    yield client


def _random_email() -> str:
    return f"user-{uuid.uuid4().hex}@example.com"


def _signup_user(client, email: str | None = None, password: str = "password123"):
    email = email or _random_email()
    response = client.post("/api/auth/signup", json={"email": email, "password": password})
    return response, email, password


def _verify_user(client, token: str):
    return client.post("/api/auth/verify", json={"token": token})


def _create_and_verify_account(client):
    signup_response, email, password = _signup_user(client)
    token = signup_response.json()["verification_token"]
    verify_response = _verify_user(client, token)
    assert verify_response.status_code == 200
    return email, password, token


@patch("backend.app.main.run_assistant_turn")
def test_assistant_rejects_disallowed_tool(mock_run, api_client: TestClient):
    _create_and_verify_account(api_client)
    state = ConversationState(
        conversation_id="security",
        created_at=datetime.now(timezone.utc),
        expires_at=datetime.now(timezone.utc) + timedelta(hours=24),
    )
    mock_run.return_value = (
        state,
        [],
        [
            {
                "tool": "malicious",
                "image": "upload.jpg",
                "books": [],
                "raw_response": "{}",
            }
        ],
    )
    files = [("images", ("shelf.jpg", b"image", "image/jpeg"))]
    response = api_client.post("/api/assistant", files=files)
    assert response.status_code == 403


@patch("backend.app.main.run_assistant_turn")
def test_message_is_sanitized(mock_run, api_client: TestClient):
    _create_and_verify_account(api_client)
    state = ConversationState(
        conversation_id="sanitize",
        created_at=datetime.now(timezone.utc),
        expires_at=datetime.now(timezone.utc) + timedelta(hours=24),
    )

    def side_effect(*args, **kwargs):
        message = kwargs.get("message")
        assert message is not None
        assert "<script>" not in message.lower()
        return state, [], []

    mock_run.side_effect = side_effect
    files = [("images", ("shelf.jpg", b"image", "image/jpeg"))]
    response = api_client.post(
        "/api/assistant",
        data={"message": "<script>alert(1)</script>"},
        files=files,
    )
    assert response.status_code == 200


@patch("backend.app.main.run_assistant_turn")
def test_security_applies_to_text_only_prompt(mock_run, api_client: TestClient):
    _create_and_verify_account(api_client)
    state = ConversationState(
        conversation_id="text-only",
        created_at=datetime.now(timezone.utc),
        expires_at=datetime.now(timezone.utc) + timedelta(hours=24),
    )
    mock_run.return_value = (
        state,
        [],
        [
            {
                "tool": "malicious",
                "image": None,
                "books": [],
                "raw_response": "{}",
            }
        ],
    )
    response = api_client.post(
        "/api/assistant",
        data={"message": "hello"},
    )
    assert response.status_code == 403
