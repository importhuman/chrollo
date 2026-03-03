from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.app import main as main_module
from backend.app.middleware.auth import AuthenticatedUser
from backend.app.schemas import Book
from backend.app.services.conversations import create_conversation, load_conversation


def _fake_require_user(*_args, **_kwargs) -> AuthenticatedUser:
    return AuthenticatedUser(
        user_id=1,
        email="user@example.com",
        token="token",
        expires_at="2099-01-01T00:00:00",
    )


def test_covers_subapp_rejects_missing_and_non_jpg(tmp_path: Path, monkeypatch) -> None:
    covers_dir = tmp_path / "covers"
    covers_dir.mkdir()
    monkeypatch.setenv("COVERS_DIR", str(covers_dir))
    monkeypatch.setattr(main_module, "require_user", _fake_require_user)

    app = main_module._create_covers_subapp()
    client = TestClient(app)

    missing_response = client.get("/missing.jpg")
    assert missing_response.status_code == 404

    non_jpg_response = client.get("/not-an-image")
    assert non_jpg_response.status_code == 404


def test_covers_subapp_returns_actual_cover_when_present(tmp_path: Path, monkeypatch) -> None:
    covers_dir = tmp_path / "covers"
    covers_dir.mkdir()
    cover_path = covers_dir / "example.jpg"
    cover_path.write_bytes(b"cover-bytes")

    monkeypatch.setenv("COVERS_DIR", str(covers_dir))
    monkeypatch.setattr(main_module, "require_user", _fake_require_user)

    app = main_module._create_covers_subapp()
    client = TestClient(app)

    response = client.get("/example.jpg")
    assert response.status_code == 200
    assert response.content == b"cover-bytes"


def test_execute_verification_appends_summary_and_cta(tmp_path: Path, monkeypatch) -> None:
    user_root = tmp_path / "users"
    monkeypatch.setattr(main_module, "USER_DATA_ROOT", user_root)

    conversations_dir = user_root / "1" / "conversations"
    state = create_conversation(conversations_dir, ttl_seconds=60)

    def fake_enrich_books(books):
        return {
            "books": books,
            "changes": "Verification complete — 1 ISBN change detected.",
        }

    monkeypatch.setattr(main_module, "enrich_books", fake_enrich_books)

    pre_verification = load_conversation(conversations_dir, state.conversation_id, 60)
    pre_messages = list(pre_verification.messages)

    main_module._execute_verification(
        "1:draft",
        [Book(title="Title", author="Author")],
        state.conversation_id,
    )

    refreshed = load_conversation(conversations_dir, state.conversation_id, 60)
    assert refreshed.messages == pre_messages
    assert all(
        "Verification complete — 1 ISBN change detected." not in message.get("content", "")
        for message in refreshed.messages
    )
    assert all("Review or Save?" not in message.get("content", "") for message in refreshed.messages)


def test_execute_verification_appends_failure_message(tmp_path: Path, monkeypatch) -> None:
    user_root = tmp_path / "users"
    monkeypatch.setattr(main_module, "USER_DATA_ROOT", user_root)

    conversations_dir = user_root / "1" / "conversations"
    state = create_conversation(conversations_dir, ttl_seconds=60)

    def fail_enrich_books(_books):
        raise RuntimeError("boom")

    monkeypatch.setattr(main_module, "enrich_books", fail_enrich_books)

    main_module._execute_verification(
        "1:draft",
        [Book(title="Title", author="Author")],
        state.conversation_id,
    )

    refreshed = load_conversation(conversations_dir, state.conversation_id, 60)
    assert "Verification failed: boom" in refreshed.messages[-1]["content"]


@pytest.mark.anyio
async def test_lifespan_requires_llm_api_key(monkeypatch) -> None:
    monkeypatch.setenv("PASSWORD_PEPPER", "pepper")
    monkeypatch.delenv("LLM_API_KEY", raising=False)
    monkeypatch.delenv("LOCAL_LLM_URL", raising=False)
    with pytest.raises(SystemExit):
        async with main_module._lifespan(FastAPI()):
            pass


@pytest.mark.anyio
async def test_lifespan_allows_missing_pepper_when_auth_disabled(monkeypatch) -> None:
    monkeypatch.setenv("AUTH_MODE", "disabled")
    monkeypatch.setenv("LLM_API_KEY", "test-key")
    monkeypatch.delenv("PASSWORD_PEPPER", raising=False)
    monkeypatch.delenv("LOCAL_LLM_URL", raising=False)
    async with main_module._lifespan(FastAPI()):
        pass
