import sqlite3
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
    sqlite3.connect(db_path).executescript(schema)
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
    monkeypatch.setattr("backend.app.main.DRAFTS_DIR", drafts_dir)

    client = TestClient(create_app())
    yield client


@patch("backend.app.main.run_assistant_turn")
def test_assistant_rejects_disallowed_tool(mock_run, api_client: TestClient):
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
