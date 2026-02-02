from __future__ import annotations

import json
from pathlib import Path

import pytest

from backend.app import config
from backend.app.schemas import Book, DetectionResult
from backend.app.services.assistant import run_assistant_turn


def _fake_detect_books(
    image_path: str, user_message: str, model: str = "gemini/gemini-3-flash-preview"
) -> tuple[DetectionResult, str]:
    detection = DetectionResult(books=[Book(title="Linchpin", author="Seth Godin")])
    return detection, '{"books": []}'


def test_run_assistant_turn_persists_serializable_tool_logs(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    conversations_dir = tmp_path / "conversations"
    conversations_dir.mkdir()

    monkeypatch.setattr(config, "get_allowed_tools", lambda: {"detect_books"})
    monkeypatch.setattr(
        "backend.app.services.assistant.detect_books",
        _fake_detect_books,
    )

    image_path = tmp_path / "test.jpg"
    image_path.write_bytes(b"fake-image")

    state, _, _ = run_assistant_turn(
        conversations_dir,
        60,
        message="Please scan",
        image_paths=[image_path],
    )

    conversation_file = conversations_dir / f"{state.conversation_id}.json"
    payload = json.loads(conversation_file.read_text(encoding="utf-8"))

    tool_logs = payload.get("tool_logs", [])
    assert tool_logs, "Expected at least one tool log"
    assert isinstance(tool_logs[0]["books"][0], dict)
