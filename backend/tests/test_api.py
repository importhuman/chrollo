import json
import sqlite3
import uuid
from contextlib import closing
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

import backend.app.main as main_module
from backend.app import config, database
from backend.app.main import create_app
from backend.app.schemas import Book, DetectionResult
from backend.app.services.conversations import (
    ConversationExpiredError,
    ConversationState,
    create_conversation,
)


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
    with database.connect(str(db_path)) as conn:
        conn.execute(
            ("INSERT INTO users (id, email, password_hash, password_salt, is_verified) VALUES (?, ?, ?, ?, 1)"),
            (1, "direct@example.com", "hash", "salt"),
        )

    client = TestClient(create_app())
    yield client, db_path, drafts_dir, conversations_dir
    client.close()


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


def _create_book(client, payload: dict) -> dict:
    response = client.post("/api/books", json=payload)
    assert response.status_code == 201
    return response.json()


def _session_rows_for_user(db_path: Path, user_id: int) -> list[sqlite3.Row]:
    with closing(sqlite3.connect(db_path)) as conn:
        conn.row_factory = sqlite3.Row
        return conn.execute(
            "SELECT session_token, created_at, expires_at FROM sessions WHERE user_id = ? ORDER BY created_at ASC",
            (user_id,),
        ).fetchall()


def _session_count_for_user(db_path: Path, user_id: int) -> int:
    with closing(sqlite3.connect(db_path)) as conn:
        return conn.execute("SELECT COUNT(*) FROM sessions WHERE user_id = ?", (user_id,)).fetchone()[0]


def _login_and_assert(client: TestClient, *, email: str, password: str, expected_status: str):
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200
    assert response.json()["status"] == expected_status
    return response


def _insert_sessions(db_path: Path, *, user_id: int, rows: list[dict[str, str]]) -> None:
    with database.connect(str(db_path)) as conn:
        conn.executemany(
            "INSERT INTO sessions (user_id, session_token, expires_at, created_at) VALUES (?, ?, ?, ?)",
            [(user_id, row["token"], row["expires_at"], row["created_at"]) for row in rows],
        )


def test_get_config_returns_auth_mode(api_client, monkeypatch):
    client, _, _, _ = api_client
    monkeypatch.setattr(config, "get_auth_mode", lambda: "disabled")
    monkeypatch.setattr(config, "get_auth_verification_required", lambda: False)
    response = client.get("/api/config")
    assert response.status_code == 200
    assert response.json() == {
        "auth_mode": "disabled",
        "auth_verification_required": False,
    }


def test_get_books_returns_rows(api_client):
    client, db_path, _, _ = api_client
    signup_response, email, _ = _signup_user(client)
    with closing(sqlite3.connect(db_path)) as conn:
        user_id = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()[0]

    with database.connect(str(db_path)) as conn:
        image_id = database.insert_image(conn, "data/uploads/test.jpg", user_id=user_id)
        detection_id = database.insert_detection(
            conn,
            image_id,
            "gemini/gemini-3-flash-preview",
            "{'books': []}'",
            user_id=user_id,
        )
        database.insert_books(
            conn,
            detection_id,
            [Book(title="T1", author="A1")],
            user_id=user_id,
        )

    _verify_user(client, signup_response.json()["verification_token"])
    response = client.get("/api/books")
    assert response.status_code == 200
    data = response.json()
    assert len(data) == 1
    assert data[0]["title"] == "T1"
    assert data[0]["author"] == "A1"
    assert data[0]["isbn"] is None
    assert data[0]["notes"] is None
    assert data[0]["metadata"] == {"reading_status": None, "tags": [], "genres": []}
    with closing(sqlite3.connect(db_path)) as conn:
        notes_value, metadata_value = conn.execute("SELECT notes, metadata FROM books").fetchone()
    assert notes_value is None
    assert json.loads(metadata_value) == {
        "reading_status": None,
        "tags": [],
        "genres": [],
    }


def test_post_books_creates_book(api_client):
    client, db_path, _, _ = api_client
    email, _, _ = _create_and_verify_account(client)

    payload = {
        "title": "New Book",
        "author": "New Author",
        "isbn": "1234567890",
        "notes": "Keep this note",
        "reading_status": "reading",
        "tags": ["tag-1"],
        "genres": ["genre-1"],
    }
    response = client.post("/api/books", json=payload)

    assert response.status_code == 201
    body = response.json()
    assert body["title"] == payload["title"]
    assert body["author"] == payload["author"]
    assert body["isbn"] == payload["isbn"]
    assert body["notes"] == payload["notes"]
    assert body["metadata"] == {
        "reading_status": payload["reading_status"],
        "tags": payload["tags"],
        "genres": payload["genres"],
    }

    with closing(sqlite3.connect(db_path)) as conn:
        user_id = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()[0]
        row = conn.execute(
            "SELECT title, author, isbn, notes, metadata, detection_id, user_id FROM books WHERE deleted_at IS NULL"
        ).fetchone()
    assert row[0] == payload["title"]
    assert row[1] == payload["author"]
    assert row[2] == payload["isbn"]
    assert row[3] == payload["notes"]
    assert json.loads(row[4]) == {
        "reading_status": payload["reading_status"],
        "tags": payload["tags"],
        "genres": payload["genres"],
    }
    assert row[6] == user_id
    detection_id = row[5]
    with closing(sqlite3.connect(db_path)) as conn:
        image_id = conn.execute("SELECT image_id FROM detections WHERE id = ?", (detection_id,)).fetchone()[0]
        image_count = conn.execute("SELECT COUNT(*) FROM images WHERE id = ?", (image_id,)).fetchone()[0]
    assert image_count == 1


def test_put_books_updates_book(api_client):
    client, db_path, _, _ = api_client
    _create_and_verify_account(client)

    created = _create_book(
        client,
        {
            "title": "Original",
            "author": "Author",
            "isbn": "111",
            "notes": "Original notes",
            "reading_status": "planned",
            "tags": ["t1"],
            "genres": ["g1"],
        },
    )

    payload = {
        "title": "Updated",
        "author": "Updated Author",
        "isbn": "222",
        "notes": "Updated notes",
        "reading_status": "finished",
        "tags": ["t2"],
        "genres": ["g2"],
    }
    response = client.put(f"/api/books/{created['id']}", json=payload)

    assert response.status_code == 200
    body = response.json()
    assert body["title"] == payload["title"]
    assert body["author"] == payload["author"]
    assert body["isbn"] == payload["isbn"]
    assert body["notes"] == payload["notes"]
    assert body["metadata"] == {
        "reading_status": payload["reading_status"],
        "tags": payload["tags"],
        "genres": payload["genres"],
    }

    with closing(sqlite3.connect(db_path)) as conn:
        row = conn.execute(
            "SELECT title, author, isbn, notes, metadata FROM books WHERE id = ?",
            (created["id"],),
        ).fetchone()
    assert row[0] == payload["title"]
    assert row[1] == payload["author"]
    assert row[2] == payload["isbn"]
    assert row[3] == payload["notes"]
    assert json.loads(row[4]) == {
        "reading_status": payload["reading_status"],
        "tags": payload["tags"],
        "genres": payload["genres"],
    }


def test_delete_book_soft_deletes(api_client):
    client, db_path, _, _ = api_client
    _create_and_verify_account(client)

    created = _create_book(
        client,
        {
            "title": "To Delete",
            "author": "Author",
            "isbn": "333",
            "notes": "Notes",
            "reading_status": "planned",
            "tags": [],
            "genres": [],
        },
    )

    response = client.delete(f"/api/books/{created['id']}")

    assert response.status_code == 204
    assert client.get("/api/books").json() == []

    with closing(sqlite3.connect(db_path)) as conn:
        deleted_at = conn.execute("SELECT deleted_at FROM books WHERE id = ?", (created["id"],)).fetchone()[0]
    assert deleted_at is not None


def test_delete_books_bulk_soft_deletes(api_client):
    client, db_path, _, _ = api_client
    _create_and_verify_account(client)

    first = _create_book(
        client,
        {
            "title": "Bulk 1",
            "author": "Author",
            "isbn": "444",
            "notes": None,
            "reading_status": None,
            "tags": [],
            "genres": [],
        },
    )
    second = _create_book(
        client,
        {
            "title": "Bulk 2",
            "author": "Author",
            "isbn": "555",
            "notes": None,
            "reading_status": None,
            "tags": [],
            "genres": [],
        },
    )

    response = client.request("DELETE", "/api/books", json={"ids": [first["id"], second["id"]]})

    assert response.status_code == 204
    assert client.get("/api/books").json() == []
    with closing(sqlite3.connect(db_path)) as conn:
        deleted_rows = conn.execute(
            "SELECT deleted_at FROM books WHERE id IN (?, ?)",
            (first["id"], second["id"]),
        ).fetchall()
    assert all(row[0] is not None for row in deleted_rows)


def test_patch_books_bulk_metadata_updates_only_metadata(api_client):
    client, _, _, _ = api_client
    _create_and_verify_account(client)

    first = _create_book(
        client,
        {
            "title": "Stay Same",
            "author": "Author",
            "isbn": "666",
            "notes": "Do not change",
            "reading_status": "planned",
            "tags": ["keep", "remove"],
            "genres": ["g1", "g2"],
        },
    )
    second = _create_book(
        client,
        {
            "title": "Stay Same 2",
            "author": "Author 2",
            "isbn": "777",
            "notes": "Keep this",
            "reading_status": "planned",
            "tags": ["keep"],
            "genres": ["g2"],
        },
    )

    payload = {
        "book_ids": [first["id"], second["id"]],
        "add_tags": ["added"],
        "remove_tags": ["remove"],
        "add_genres": ["g3"],
        "remove_genres": ["g2"],
        "set_status": "finished",
    }
    response = client.patch("/api/books/bulk-metadata", json=payload)

    assert response.status_code == 200
    data = {item["id"]: item for item in response.json()}
    assert set(data.keys()) == {first["id"], second["id"]}

    for book_id, original in [(first["id"], first), (second["id"], second)]:
        updated = data[book_id]
        assert updated["title"] == original["title"]
        assert updated["author"] == original["author"]
        assert updated["notes"] == original["notes"]
        assert updated["metadata"]["reading_status"] == "finished"
        assert set(updated["metadata"]["tags"]) == {"keep", "added"}
        assert set(updated["metadata"]["genres"]) == {"g1", "g3"} if book_id == first["id"] else {"g3"}


@patch("backend.app.main.detect_books")
def test_post_chat_creates_draft(mock_detect, api_client, monkeypatch):
    client, db_path, drafts_dir, conversations_dir = api_client
    email, _, _ = _create_and_verify_account(client)
    monkeypatch.setattr(main_module.config, "get_assistant_model", lambda: "test-model")
    detection_result = DetectionResult.model_validate({"books": [{"title": "Found", "author": "Lens"}]})
    mock_detect.return_value = (detection_result, '{"books": []}')

    files = {"image": ("shelf.jpg", b"fake-image", "image/jpeg")}
    response = client.post("/api/chat", data={"message": "hi"}, files=files)

    assert response.status_code == 200
    body = response.json()
    assert body["books"][0]["title"] == "Found"
    with closing(sqlite3.connect(db_path)) as conn:
        user_id = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()[0]
    user_data_root = main_module.USER_DATA_ROOT
    metadata_path = user_data_root / str(user_id) / "drafts" / f"{body['draft_id']}.json"
    assert metadata_path.exists()
    metadata_payload = json.loads(metadata_path.read_text(encoding="utf-8"))
    assert metadata_payload["model"] == "test-model"


@patch("backend.app.main.detect_books")
def test_delete_draft_removes_files(mock_detect, api_client):
    client, db_path, drafts_dir, _ = api_client
    email, _, _ = _create_and_verify_account(client)
    detection_result = DetectionResult.model_validate({"books": [{"title": "Found", "author": "Lens"}]})
    mock_detect.return_value = (detection_result, '{"books": []}')

    files = {"image": ("shelf.jpg", b"fake-image", "image/jpeg")}
    response = client.post("/api/chat", data={"message": "hi"}, files=files)

    assert response.status_code == 200
    body = response.json()
    with closing(sqlite3.connect(db_path)) as conn:
        user_id = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()[0]
    user_data_root = main_module.USER_DATA_ROOT
    metadata_path = user_data_root / str(user_id) / "drafts" / f"{body['draft_id']}.json"
    assert metadata_path.exists()
    metadata_payload = json.loads(metadata_path.read_text(encoding="utf-8"))
    image_path = Path(metadata_payload["image_path"])
    assert image_path.exists()

    delete_response = client.delete(f"/api/drafts/{body['draft_id']}")

    assert delete_response.status_code == 204
    assert not metadata_path.exists()
    assert not image_path.exists()

    with closing(sqlite3.connect(db_path)) as conn:
        assert conn.execute("SELECT COUNT(*) FROM detections").fetchone()[0] == 0


@patch("backend.app.main.detect_books")
def test_persist_draft_creates_books(mock_detect, api_client):
    client, db_path, drafts_dir, _ = api_client
    _create_and_verify_account(client)
    detection_result = DetectionResult.model_validate({"books": [{"title": "Detected", "author": "AI"}]})
    mock_detect.return_value = (detection_result, '{"books": []}')

    files = {"image": ("shelf.jpg", b"fake-image", "image/jpeg")}
    chat_response = client.post("/api/chat", files=files)
    draft_id = chat_response.json()["draft_id"]

    payload = {"books": [{"title": "Edited", "author": "Author"}]}
    persist_response = client.post(f"/api/drafts/{draft_id}/persist", json=payload)

    assert persist_response.status_code == 200
    detection_id = persist_response.json()["detection_id"]
    assert isinstance(detection_id, int) and detection_id > 0

    with closing(sqlite3.connect(db_path)) as conn:
        books = conn.execute("SELECT title, author FROM books").fetchall()
    assert books == [("Edited", "Author")]

    assert not (drafts_dir / f"{draft_id}.json").exists()

    get_response = client.get("/api/books")
    assert get_response.json()[0]["title"] == "Edited"


@patch("backend.app.main.run_assistant_turn")
def test_post_assistant_creates_conversation(mock_run, api_client):
    client, _, _, _ = api_client
    _create_and_verify_account(client)
    state = ConversationState(
        conversation_id="conv-1",
        created_at=datetime(2025, 1, 1, tzinfo=timezone.utc),
        expires_at=datetime(2025, 1, 1, tzinfo=timezone.utc) + timedelta(hours=1),
    )
    mock_run.return_value = (
        state,
        [Book(title="Cloud Atlas", author="David Mitchell")],
        [
            {
                "tool": "detect_books",
                "image": "img.jpg",
                "books": [],
                "raw_response": "{}",
            }
        ],
    )

    files = [
        ("images", ("shelf-1.jpg", b"image1", "image/jpeg")),
        ("images", ("shelf-2.jpg", b"image2", "image/jpeg")),
    ]
    response = client.post(
        "/api/assistant",
        data={"message": "Find books"},
        files=files,
    )

    assert response.status_code == 200
    body = response.json()
    assert body["conversation_id"] == "conv-1"
    assert body["books"][0]["title"] == "Cloud Atlas"
    assert len(mock_run.call_args[1]["image_paths"]) == 2


@patch("backend.app.main.run_assistant_turn")
def test_post_assistant_attaches_images_to_messages(mock_run, api_client):
    client, db_path, _, _ = api_client
    email, _, _ = _create_and_verify_account(client)
    now = datetime.now(timezone.utc)
    state = ConversationState(
        conversation_id="conv-attachments",
        created_at=now,
        expires_at=now + timedelta(hours=1),
        messages=[
            {"role": "user", "content": "Find books"},
            {"role": "assistant", "content": "done"},
        ],
    )
    mock_run.return_value = (state, [], [])

    files = [
        ("images", ("shelf-1.jpg", b"image1", "image/jpeg")),
        ("images", ("shelf-2.jpg", b"image2", "image/jpeg")),
    ]
    response = client.post(
        "/api/assistant",
        data={"message": "Find books"},
        files=files,
    )

    assert response.status_code == 200
    body = response.json()
    user_message = body["messages"][0]
    assert user_message["role"] == "user"
    assert user_message["attachments"]
    assert [attachment["filename"] for attachment in user_message["attachments"]] == [
        "shelf-1.jpg",
        "shelf-2.jpg",
    ]
    assert all(
        attachment["url"].startswith(f"/assistant-images/{state.conversation_id}/")
        for attachment in user_message["attachments"]
    )

    conversation = client.get(f"/api/conversations/{state.conversation_id}")
    assert conversation.status_code == 200
    stored_message = conversation.json()["messages"][0]
    assert stored_message["attachments"][0]["filename"] == "shelf-1.jpg"


@patch("backend.app.main.run_assistant_turn")
def test_post_assistant_refreshes_ttl(mock_run, api_client):
    client, _, _, _ = api_client
    _create_and_verify_account(client)
    first_state = ConversationState(
        conversation_id="conv-refresh",
        created_at=datetime(2025, 1, 1, tzinfo=timezone.utc),
        expires_at=datetime(2025, 1, 1, tzinfo=timezone.utc) + timedelta(minutes=5),
    )
    second_state = ConversationState(
        conversation_id="conv-refresh",
        created_at=first_state.created_at,
        expires_at=first_state.expires_at + timedelta(minutes=5),
    )
    mock_run.side_effect = [
        (first_state, [], []),
        (second_state, [], []),
    ]

    single_file = [("images", ("shelf.jpg", b"image", "image/jpeg"))]
    first = client.post("/api/assistant", files=single_file)
    second = client.post(
        "/api/assistant",
        data={"conversation_id": first.json()["conversation_id"]},
        files=single_file,
    )

    first_expires = datetime.fromisoformat(first.json()["expires_at"])
    second_expires = datetime.fromisoformat(second.json()["expires_at"])

    assert second_expires > first_expires
    assert mock_run.call_args_list[1][1]["conversation_id"] == "conv-refresh"


@patch("backend.app.main.run_assistant_turn")
def test_post_assistant_rejects_expired_id(mock_run, api_client):
    client, _, _, _ = api_client
    _create_and_verify_account(client)
    mock_run.side_effect = ConversationExpiredError("conv-expired")

    single = [("images", ("shelf.jpg", b"image", "image/jpeg"))]
    response = client.post(
        "/api/assistant",
        data={"conversation_id": "conv-expired"},
        files=single,
    )

    assert response.status_code == 410


@patch("backend.app.main.run_assistant_turn")
def test_post_assistant_accepts_text_only(mock_run, api_client):
    client, _, _, _ = api_client
    _create_and_verify_account(client)
    state = ConversationState(
        conversation_id="text-only",
        created_at=datetime(2025, 1, 1, tzinfo=timezone.utc),
        expires_at=datetime(2025, 1, 1, tzinfo=timezone.utc) + timedelta(hours=1),
    )
    mock_run.return_value = (state, [], [])

    response = client.post("/api/assistant", data={"message": "Status"})

    assert response.status_code == 200
    body = response.json()
    assert body["conversation_id"] == "text-only"
    assert body["books"] == []
    assert body["tool_logs"] == []
    assert body["draft_id"] == ""
    assert mock_run.call_args[1]["image_paths"] == []


def test_get_conversations_lists_persisted_items(api_client):
    client, db_path, _, conversations_dir = api_client
    email, _, _ = _create_and_verify_account(client)
    with closing(sqlite3.connect(db_path)) as conn:
        user_id = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()[0]
    user_conversations_dir = main_module.USER_DATA_ROOT / str(user_id) / "conversations"
    user_conversations_dir.mkdir(parents=True, exist_ok=True)

    state = create_conversation(user_conversations_dir, ttl_seconds=86400)
    state.messages = [{"role": "user", "content": "hello"}]
    (user_conversations_dir / f"{state.conversation_id}.json").write_text(json.dumps(state.to_dict()), encoding="utf-8")

    response = client.get("/api/conversations")

    assert response.status_code == 200
    body = response.json()
    assert len(body) == 1
    assert body[0]["id"] == state.conversation_id


def test_get_conversation_returns_messages_for_existing_id(api_client):
    client, db_path, _, conversations_dir = api_client
    email, _, _ = _create_and_verify_account(client)
    with closing(sqlite3.connect(db_path)) as conn:
        user_id = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()[0]
    user_conversations_dir = main_module.USER_DATA_ROOT / str(user_id) / "conversations"
    user_conversations_dir.mkdir(parents=True, exist_ok=True)

    state = create_conversation(user_conversations_dir, ttl_seconds=86400)
    state.messages = [
        {"role": "user", "content": "hello"},
        {"role": "assistant", "content": "world"},
    ]
    state.tool_logs = [{"tool": "detect_books", "image": None, "books": [], "raw_response": "{}"}]
    (user_conversations_dir / f"{state.conversation_id}.json").write_text(json.dumps(state.to_dict()), encoding="utf-8")

    response = client.get(f"/api/conversations/{state.conversation_id}")

    assert response.status_code == 200
    body = response.json()
    assert body["conversation_id"] == state.conversation_id
    assert body["messages"][1]["content"] == "world"
    assert body["tool_logs"][0]["tool"] == "detect_books"


def test_post_assistant_handles_none_assistant_content(api_client, monkeypatch):
    client, _, _, _ = api_client
    _create_and_verify_account(client)

    monkeypatch.setattr(
        "backend.app.services.assistant.completion",
        lambda **kwargs: SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=None))]),
    )

    response = client.post(
        "/api/assistant",
        data={"message": "Add 1984 by George Orwell"},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["messages"][-1]["role"] == "assistant"
    assert body["messages"][-1]["content"] == ""


def test_signup_requires_verification(api_client):
    client, db_path, _, _ = api_client
    response, email, _ = _signup_user(client)

    body = response.json()
    assert body["status"] == "pending_verification"
    assert body["verification_token"]
    assert "/auth/verify?token=" in body["verification_url"]

    with closing(sqlite3.connect(db_path)) as conn:
        row = conn.execute("SELECT id, is_verified FROM users WHERE email = ?", (email,)).fetchone()
        assert row is not None
        user_id, is_verified = row
        assert is_verified == 0
        token_count = conn.execute(
            "SELECT COUNT(*) FROM email_verification_tokens WHERE user_id = ?",
            (user_id,),
        ).fetchone()[0]
        assert token_count == 1


def test_auth_me_bootstraps_local_user(api_client, monkeypatch):
    client, db_path, _, _ = api_client
    monkeypatch.setattr(config, "get_auth_mode", lambda: "disabled")
    response = client.get("/api/auth/me")
    assert response.status_code == 200
    assert response.json()["status"] == "authenticated"
    assert "chrollo_session" in response.cookies
    with closing(sqlite3.connect(db_path)) as conn:
        user_row = conn.execute("SELECT email FROM users").fetchone()
    assert user_row is not None


def test_signup_skips_verification_when_disabled(api_client, monkeypatch):
    client, _, _, _ = api_client
    monkeypatch.setattr(config, "get_auth_mode", lambda: "enabled")
    monkeypatch.setattr(config, "get_auth_verification_required", lambda: False)
    response = client.post("/api/auth/signup", json={"email": _random_email(), "password": "password123"})
    assert response.status_code == 200
    assert response.json()["status"] == "authenticated"
    assert "chrollo_session" in response.cookies


def test_verify_creates_session_and_marks_user(api_client):
    client, db_path, _, _ = api_client
    signup_response, email, _ = _signup_user(client)
    token = signup_response.json()["verification_token"]
    verify_response = _verify_user(client, token)

    assert verify_response.json()["status"] == "authenticated"
    assert verify_response.cookies.get("chrollo_session")

    with closing(sqlite3.connect(db_path)) as conn:
        verified = conn.execute("SELECT is_verified FROM users WHERE email = ?", (email,)).fetchone()[0]
        assert verified == 1
        session_count = conn.execute(
            ("SELECT COUNT(*) FROM sessions WHERE user_id = (SELECT id FROM users WHERE email = ?)"),
            (email,),
        ).fetchone()[0]
        assert session_count == 1


def test_unverified_login_requires_email(api_client):
    client, _, _, _ = api_client
    signup_response, email, password = _signup_user(client)
    login_response = client.post("/api/auth/login", json={"email": email, "password": password})

    assert login_response.json()["status"] == "check_email"
    assert login_response.cookies.get("chrollo_session") is None


def test_login_sets_cookie_after_verification(api_client):
    client, _, _, _ = api_client
    email, password, _ = _create_and_verify_account(client)
    login_response = client.post("/api/auth/login", json={"email": email, "password": password})

    assert login_response.json()["status"] == "authenticated"
    assert login_response.cookies.get("chrollo_session")


def test_login_below_cap_succeeds_without_identifier_leakage(api_client):
    client, db_path, _, _ = api_client
    email, password, _ = _create_and_verify_account(client)
    assert client.post("/api/auth/logout").status_code == 200
    with closing(sqlite3.connect(db_path)) as conn:
        user_id = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()[0]

    now = datetime.now(timezone.utc)
    _insert_sessions(
        db_path,
        user_id=user_id,
        rows=[
            {
                "token": "expired-seeded",
                "created_at": (now - timedelta(hours=4)).isoformat(),
                "expires_at": (now - timedelta(minutes=10)).isoformat(),
            },
            {
                "token": "active-seeded-1",
                "created_at": (now - timedelta(hours=3)).isoformat(),
                "expires_at": (now + timedelta(hours=1)).isoformat(),
            },
            {
                "token": "active-seeded-2",
                "created_at": (now - timedelta(hours=2)).isoformat(),
                "expires_at": (now + timedelta(hours=2)).isoformat(),
            },
        ],
    )

    response = _login_and_assert(client, email=email, password=password, expected_status="authenticated")
    payload = response.json()
    active_rows = _session_rows_for_user(db_path, user_id)
    active_tokens = [row["session_token"] for row in active_rows if datetime.fromisoformat(row["expires_at"]) >= now]

    assert response.cookies.get("chrollo_session")
    assert "revoke_token" not in payload
    assert payload["status"] == "authenticated"
    assert str(user_id) not in response.text
    assert "max_sessions" not in response.text
    assert active_tokens[:2] == ["active-seeded-1", "active-seeded-2"]
    assert len(active_tokens) == 3
    assert any(row["session_token"] == "expired-seeded" for row in active_rows)


def test_logout_invalidates_cached_session(api_client):
    client, _, _, _ = api_client
    email, password, _ = _create_and_verify_account(client)

    login_response = client.post("/api/auth/login", json={"email": email, "password": password})
    token = login_response.cookies.get("chrollo_session")
    assert token

    cached_response = client.get("/api/books")
    assert cached_response.status_code == 200

    logout_response = client.post("/api/auth/logout")
    assert logout_response.status_code == 200

    client.cookies.set("chrollo_session", token, path="/")
    stale_response = client.get("/api/books")
    assert stale_response.status_code == 401


def test_login_at_cap_evicts_oldest_session_in_one_request(api_client):
    client, db_path, _, _ = api_client
    email, password, _ = _create_and_verify_account(client)
    assert client.post("/api/auth/logout").status_code == 200
    with closing(sqlite3.connect(db_path)) as conn:
        user_id = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()[0]

    now = datetime.now(timezone.utc)
    _insert_sessions(
        db_path,
        user_id=user_id,
        rows=[
            {
                "token": f"active-seeded-{index}",
                "created_at": (now - timedelta(hours=4 - index)).isoformat(),
                "expires_at": (now + timedelta(hours=2)).isoformat(),
            }
            for index in range(4)
        ],
    )

    response = _login_and_assert(client, email=email, password=password, expected_status="authenticated")
    payload = response.json()
    session_rows = _session_rows_for_user(db_path, user_id)
    session_tokens = [row["session_token"] for row in session_rows]

    assert response.cookies.get("chrollo_session")
    assert payload == {
        "status": "authenticated",
        "message": "Logged in",
        "verification_token": None,
        "verification_url": None,
        "reset_token": None,
        "reset_url": None,
    }
    assert "active-seeded-0" not in session_tokens
    assert session_tokens[:3] == ["active-seeded-1", "active-seeded-2", "active-seeded-3"]
    assert len(session_tokens) == 4
    assert response.cookies.get("chrollo_session") in session_tokens
    assert "max_sessions" not in response.text
    assert "revoke_token" not in response.text
    assert str(user_id) not in response.text


def test_evicted_session_is_rejected_by_auth_me_and_books(api_client):
    client, db_path, _, _ = api_client
    email, password, _ = _create_and_verify_account(client)
    assert client.post("/api/auth/logout").status_code == 200
    with closing(sqlite3.connect(db_path)) as conn:
        user_id = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()[0]

    now = datetime.now(timezone.utc)
    oldest_token = "active-seeded-0"
    _insert_sessions(
        db_path,
        user_id=user_id,
        rows=[
            {
                "token": f"active-seeded-{index}",
                "created_at": (now - timedelta(hours=4 - index)).isoformat(),
                "expires_at": (now + timedelta(hours=2)).isoformat(),
            }
            for index in range(4)
        ],
    )

    turnover_response = _login_and_assert(client, email=email, password=password, expected_status="authenticated")
    assert turnover_response.cookies.get("chrollo_session")

    client.cookies.set("chrollo_session", oldest_token, path="/")
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/books").status_code == 401


def test_cached_evicted_session_is_pruned_and_rejected(api_client):
    client, db_path, _, _ = api_client
    email, password, _ = _create_and_verify_account(client)
    assert client.post("/api/auth/logout").status_code == 200
    with closing(sqlite3.connect(db_path)) as conn:
        user_id = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()[0]

    now = datetime.now(timezone.utc)
    oldest_token = "cached-oldest"
    _insert_sessions(
        db_path,
        user_id=user_id,
        rows=[
            {
                "token": oldest_token if index == 0 else f"active-seeded-{index}",
                "created_at": (now - timedelta(hours=4 - index)).isoformat(),
                "expires_at": (now + timedelta(hours=2)).isoformat(),
            }
            for index in range(4)
        ],
    )

    client.cookies.set("chrollo_session", oldest_token, path="/")
    assert client.get("/api/books").status_code == 200

    turnover_response = _login_and_assert(client, email=email, password=password, expected_status="authenticated")
    assert turnover_response.cookies.get("chrollo_session") != oldest_token

    client.cookies.set("chrollo_session", oldest_token, path="/")
    assert client.get("/api/books").status_code == 401
    assert client.get("/api/auth/me").status_code == 401


def test_password_reset_confirm_checks_token_before_password(api_client):
    client, _, _, _ = api_client
    response = client.post(
        "/api/auth/password-reset/confirm",
        json={
            "token": "invalid",
            "password": "short",
            "confirm_password": "mismatch",
        },
    )
    assert response.status_code == 400
    assert response.json()["detail"] == "Invalid or expired token"


def test_books_requires_auth(api_client):
    client, _, _, _ = api_client
    response = client.get("/api/books")
    assert response.status_code == 401


def test_chat_requires_auth(api_client):
    client, _, _, _ = api_client
    files = {"image": ("shelf.jpg", b"fake", "image/jpeg")}
    response = client.post("/api/chat", files=files)
    assert response.status_code == 401


def test_assistant_requires_auth(api_client):
    client, _, _, _ = api_client
    response = client.post("/api/assistant", data={"message": "hi"})
    assert response.status_code == 401


def test_persist_requires_auth(api_client):
    client, _, _, _ = api_client
    response = client.post("/api/drafts/unknown/persist", json={"books": []})
    assert response.status_code == 401


def test_metadata_vocabulary_returns_defaults_and_custom(api_client):
    client, db_path, _, _ = api_client
    email, _, _ = _create_and_verify_account(client)
    with closing(sqlite3.connect(db_path)) as conn:
        user_id = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()[0]

    with database.connect(str(db_path)) as conn:
        image_id = database.insert_image(conn, "data/uploads/test.jpg", user_id=user_id)
        detection_id = database.insert_detection(
            conn,
            image_id,
            "gemini/gemini-3-flash-preview",
            '{"books": []}',
            user_id=user_id,
        )
        database.insert_books(
            conn,
            detection_id,
            [
                Book(
                    title="Custom",
                    author="Author",
                    metadata={
                        "reading_status": "re-reading",
                        "genres": ["cozy mystery"],
                        "tags": ["tag"],
                        "extra": "drop",
                    },
                )
            ],
            user_id=user_id,
        )

    response = client.get("/api/metadata/vocabulary")
    assert response.status_code == 200
    payload = response.json()
    assert payload["reading_statuses"]["defaults"]
    assert "re-reading" in payload["reading_statuses"]["custom"]
    assert "cozy mystery" in payload["genres"]["custom"]
