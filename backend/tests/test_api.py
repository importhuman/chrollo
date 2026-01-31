import sqlite3
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from backend.app import config, database
from backend.app.main import create_app
from backend.app.schemas import Book, DetectionResult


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

    monkeypatch.setattr(config, "get_db_path", lambda: str(db_path))
    monkeypatch.setattr(config, "get_uploads_dir", lambda: str(uploads_dir))
    monkeypatch.setattr("backend.app.main.DRAFTS_DIR", drafts_dir)

    client = TestClient(create_app())
    yield client, db_path, drafts_dir
    client.close()


def test_get_books_returns_rows(api_client):
    client, db_path, _ = api_client

    with database.connect(str(db_path)) as conn:
        image_id = database.insert_image(conn, "data/uploads/test.jpg")
        detection_id = database.insert_detection(
            conn,
            image_id,
            "gemini/gemini-3-flash-preview",
            "{'books': []}'",
        )
        database.insert_books(conn, detection_id, [Book(title="T1", author="A1")])

    response = client.get("/api/books")
    assert response.status_code == 200
    data = response.json()
    assert len(data) == 1
    assert data[0]["title"] == "T1"
    assert data[0]["author"] == "A1"


@patch("backend.app.main.detect_books")
def test_post_chat_creates_draft(mock_detect, api_client):
    client, db_path, drafts_dir = api_client
    detection_result = DetectionResult.model_validate(
        {"books": [{"title": "Found", "author": "Lens"}]}  # noqa: WPS221
    )
    mock_detect.return_value = (detection_result, '{"books": []}')

    files = {"image": ("shelf.jpg", b"fake-image", "image/jpeg")}
    response = client.post("/api/chat", data={"message": "hi"}, files=files)

    assert response.status_code == 200
    body = response.json()
    assert body["books"][0]["title"] == "Found"
    metadata_path = drafts_dir / f"{body['draft_id']}.json"
    assert metadata_path.exists()

    conn = sqlite3.connect(db_path)
    assert conn.execute("SELECT COUNT(*) FROM detections").fetchone()[0] == 0


@patch("backend.app.main.detect_books")
def test_persist_draft_creates_books(mock_detect, api_client):
    client, db_path, drafts_dir = api_client
    detection_result = DetectionResult.model_validate(
        {"books": [{"title": "Detected", "author": "AI"}]}
    )
    mock_detect.return_value = (detection_result, '{"books": []}')

    files = {"image": ("shelf.jpg", b"fake-image", "image/jpeg")}
    chat_response = client.post("/api/chat", files=files)
    draft_id = chat_response.json()["draft_id"]

    payload = {"books": [{"title": "Edited", "author": "Author"}]}
    persist_response = client.post(f"/api/drafts/{draft_id}/persist", json=payload)

    assert persist_response.status_code == 200
    detection_id = persist_response.json()["detection_id"]
    assert isinstance(detection_id, int) and detection_id > 0

    books = (
        sqlite3.connect(db_path).execute("SELECT title, author FROM books").fetchall()
    )
    assert books == [("Edited", "Author")]

    assert not (drafts_dir / f"{draft_id}.json").exists()

    get_response = client.get("/api/books")
    assert get_response.json()[0]["title"] == "Edited"
