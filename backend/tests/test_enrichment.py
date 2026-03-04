import json
import sqlite3
import uuid
from contextlib import closing
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from backend.app import main as main_module
from backend.app.schemas import Book
from backend.app.services.conversations import ConversationState, persist_conversation
from backend.app.services.enrichment import enrich_books
from backend.tests.test_api import _create_and_verify_account

pytest_plugins = ["backend.tests.test_api"]


def test_enrich_books_returns_changes() -> None:
    result = enrich_books([Book(title="Example", author="Author")])

    assert "changes" in result
    assert isinstance(result["changes"], str)
    assert result["changes"] != ""
    assert "books" in result
    assert len(result["books"]) == 1


def _run_assistant_scan(client: TestClient) -> tuple[str, str]:
    files = [("images", ("shelf.jpg", b"fake", "image/jpeg"))]
    response = client.post("/api/assistant", data={"message": "scan"}, files=files)
    response.raise_for_status()
    body = response.json()
    return body["draft_id"], body["conversation_id"]


def test_draft_verification_endpoints(api_client, monkeypatch) -> None:
    client, db_path, _, _ = api_client
    email, _, _ = _create_and_verify_account(client)

    detected_book = Book(title="Sample", author="Author")
    fake_conversation_id = uuid.uuid4().hex

    def fake_run_assistant_turn(
        conversations_dir_arg,
        ttl_seconds,
        *,
        message,
        image_paths,
        conversation_id,
        user_id,
    ):
        now = datetime.now(timezone.utc)
        state = ConversationState(
            conversation_id=conversation_id or fake_conversation_id,
            created_at=now,
            expires_at=now + timedelta(seconds=ttl_seconds),
            messages=[
                {"role": "user", "content": "scan"},
                {
                    "role": "assistant",
                    "content": "detect_books tool detected 1 book: Sample by Author.",
                },
                {"role": "assistant", "content": "books found"},
            ],
            tool_logs=[
                {
                    "tool": "detect_books",
                    "image": None,
                    "books": [{"title": "Sample", "author": "Author"}],
                    "raw_response": "{}",
                }
            ],
            latest_message="scan",
        )
        persist_conversation(conversations_dir_arg, state)
        return state, [detected_book], state.tool_logs

    monkeypatch.setattr(
        "backend.app.main.run_assistant_turn",
        fake_run_assistant_turn,
    )
    draft_id, conversation_id = _run_assistant_scan(client)

    def custom_enrich(books: list[Book]) -> dict[str, object]:
        return {"books": books, "changes": "2 ISBN matches"}

    monkeypatch.setattr("backend.app.services.enrichment.enrich_books", custom_enrich)
    monkeypatch.setattr("backend.app.main.enrich_books", custom_enrich)

    start_response = client.post(f"/api/drafts/{draft_id}/verify", json={"conversation_id": conversation_id})
    assert start_response.status_code == 200
    assert start_response.json()["status"] == "pending"

    status_response = client.get(f"/api/drafts/{draft_id}/verify")
    assert status_response.status_code == 200
    payload = status_response.json()
    assert payload["status"] == "complete"
    assert payload["summary"] == "2 ISBN matches"
    assert payload["books"]

    with closing(sqlite3.connect(db_path)) as conn:
        user_id = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()[0]
    user_conversations_dir = main_module.USER_DATA_ROOT / str(user_id) / "conversations"
    conversation_file = user_conversations_dir / f"{conversation_id}.json"
    assert conversation_file.exists()
    transcript = json.loads(conversation_file.read_text(encoding="utf-8"))
    messages = transcript.get("messages", [])
    assert any("detect_books tool detected" in message.get("content", "") for message in messages)
    assert messages[-1]["content"] == "Verifying details and fetching ISBNs…"
    assert all("2 ISBN matches" not in message.get("content", "") for message in messages)
    assert all("Review or Save?" not in message.get("content", "") for message in messages)
