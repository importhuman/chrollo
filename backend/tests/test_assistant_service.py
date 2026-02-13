from __future__ import annotations

import json
import sqlite3
from contextlib import closing
from pathlib import Path
from types import SimpleNamespace

import pytest
from litellm.exceptions import ServiceUnavailableError

from backend.app import config
from backend.app.schemas import Book, DetectionResult
from backend.app.services import assistant
from backend.app.services.assistant import run_assistant_turn


def _fake_detect_books(
    image_path: str | list[str],
    user_message: str,
    model: str = "gemini/gemini-3-pro-preview",
) -> tuple[DetectionResult, str]:
    detection = DetectionResult(books=[Book(title="Linchpin", author="Seth Godin")])
    return detection, '{"books": []}'


class _FakeCompletionResponse:
    def __init__(self, content: str) -> None:
        self.choices = [SimpleNamespace(message=SimpleNamespace(content=content))]


class _FakeCompletionWithTools:
    def __init__(self, content: str, tool_calls: list[dict[str, object]]) -> None:
        self.choices = [
            SimpleNamespace(
                message=SimpleNamespace(content=content, tool_calls=tool_calls)
            )
        ]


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
    monkeypatch.setattr(
        "backend.app.services.assistant.completion",
        lambda **kwargs: _FakeCompletionResponse("Detection summary"),
    )

    image_path = tmp_path / "test.jpg"
    image_path.write_bytes(b"fake-image")

    state, _, _ = run_assistant_turn(
        conversations_dir,
        60,
        message="Please scan",
        image_paths=[image_path],
        user_id=1,
    )

    conversation_file = conversations_dir / f"{state.conversation_id}.json"
    payload = json.loads(conversation_file.read_text(encoding="utf-8"))

    tool_logs = payload.get("tool_logs", [])
    assert tool_logs, "Expected at least one tool log"
    assert isinstance(tool_logs[0]["books"][0], dict)
    assert payload["messages"][-1]["role"] == "assistant"
    assert payload["messages"][-1]["content"] == "Detection summary"


def test_run_assistant_turn_handles_text_only_prompt(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    conversations_dir = tmp_path / "conversations"
    conversations_dir.mkdir()

    monkeypatch.setattr(config, "get_allowed_tools", lambda: {"detect_books"})

    def fail_detect(*args, **kwargs):
        raise AssertionError("detect_books should not run without images")

    monkeypatch.setattr("backend.app.services.assistant.detect_books", fail_detect)
    monkeypatch.setattr(
        "backend.app.services.assistant.completion",
        lambda **kwargs: _FakeCompletionResponse("Assistant reply"),
    )

    state, books, logs = run_assistant_turn(
        conversations_dir,
        60,
        message="Hello there",
        image_paths=[],
        user_id=1,
    )

    assert books == []
    assert logs == []

    conversation_file = conversations_dir / f"{state.conversation_id}.json"
    payload = json.loads(conversation_file.read_text(encoding="utf-8"))
    assert payload["latest_message"] == "Hello there"
    assert payload["messages"][0]["content"] == "Hello there"


def test_run_assistant_turn_batches_images_into_single_detection_call(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    conversations_dir = tmp_path / "conversations"
    conversations_dir.mkdir()

    captured_paths: list[str] = []

    def fake_detect_books(
        image_paths: str | list[str],
        user_message: str,
        model: str = "gemini/gemini-3-pro-preview",
    ) -> tuple[DetectionResult, str]:
        nonlocal captured_paths
        captured_paths = [image_paths] if isinstance(image_paths, str) else image_paths
        detection = DetectionResult(
            books=[
                Book(title="Book A", author="Author A"),
                Book(title="Book B", author="Author B"),
            ]
        )
        return detection, '{"books": []}'

    captured_messages: list[list[dict[str, str]]] = []

    monkeypatch.setattr(config, "get_allowed_tools", lambda: {"detect_books"})
    monkeypatch.setattr(
        "backend.app.services.assistant.detect_books", fake_detect_books
    )

    def fake_completion(**kwargs):
        captured_messages.append(kwargs["messages"])
        return _FakeCompletionResponse("Detection summary")

    monkeypatch.setattr("backend.app.services.assistant.completion", fake_completion)

    image_path_one = tmp_path / "one.jpg"
    image_path_two = tmp_path / "two.jpg"
    image_path_one.write_bytes(b"img-1")
    image_path_two.write_bytes(b"img-2")

    _, _, new_logs = run_assistant_turn(
        conversations_dir,
        60,
        message="",
        image_paths=[image_path_one, image_path_two],
        user_id=1,
    )

    assert captured_paths == [str(image_path_one), str(image_path_two)]
    assert len(new_logs) == 1
    assert new_logs[0]["image"] is None
    assert (
        "Detected books:\n- Book A by Author A\n- Book B by Author B"
        in captured_messages[0][-1]["content"]
    )


def test_run_assistant_turn_coerces_none_assistant_content(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    conversations_dir = tmp_path / "conversations"
    conversations_dir.mkdir()

    monkeypatch.setattr(config, "get_allowed_tools", lambda: {"detect_books"})
    monkeypatch.setattr(
        "backend.app.services.assistant.completion",
        lambda **kwargs: _FakeCompletionResponse(None),
    )

    state, books, logs = run_assistant_turn(
        conversations_dir,
        60,
        message="Add 1984 by George Orwell",
        image_paths=[],
        user_id=1,
    )

    assert books == []
    assert logs == []
    assert state.messages[-1]["role"] == "assistant"
    assert state.messages[-1]["content"] == ""


def test_run_assistant_turn_normalizes_loaded_message_content(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    conversations_dir = tmp_path / "conversations"
    conversations_dir.mkdir()

    monkeypatch.setattr(config, "get_allowed_tools", lambda: {"detect_books"})
    monkeypatch.setattr(
        "backend.app.services.assistant.completion",
        lambda **kwargs: _FakeCompletionResponse("first"),
    )

    initial_state, _, _ = run_assistant_turn(
        conversations_dir,
        60,
        message="hello",
        image_paths=[],
        user_id=1,
    )

    conversation_file = conversations_dir / f"{initial_state.conversation_id}.json"
    payload = json.loads(conversation_file.read_text(encoding="utf-8"))
    payload["messages"][0]["content"] = None
    conversation_file.write_text(json.dumps(payload), encoding="utf-8")

    monkeypatch.setattr(
        "backend.app.services.assistant.completion",
        lambda **kwargs: _FakeCompletionResponse("second"),
    )

    state, _, _ = run_assistant_turn(
        conversations_dir,
        60,
        message="follow-up",
        image_paths=[],
        conversation_id=initial_state.conversation_id,
        user_id=1,
    )

    assert all(isinstance(message["content"], str) for message in state.messages)


def test_run_assistant_turn_logs_debug_for_non_text_provider_reply(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    conversations_dir = tmp_path / "conversations"
    conversations_dir.mkdir()

    monkeypatch.setattr(config, "get_allowed_tools", lambda: {"detect_books"})

    def fake_completion(**kwargs):
        return SimpleNamespace(
            choices=[
                SimpleNamespace(
                    message=SimpleNamespace(
                        content=None,
                        tool_calls=[
                            {"type": "function", "function": {"name": "save_book"}}
                        ],
                    )
                )
            ]
        )

    monkeypatch.setattr("backend.app.services.assistant.completion", fake_completion)

    with caplog.at_level("DEBUG"):
        run_assistant_turn(
            conversations_dir,
            60,
            message="Add 1984 by George Orwell",
            image_paths=[],
            user_id=1,
        )

    assert any(
        "Non-text assistant reply" in record.message for record in caplog.records
    )
    assert any("assistant_message=" in record.message for record in caplog.records)
    assert any("save_book" in record.message for record in caplog.records)


def test_run_assistant_turn_handles_llm_failure_gracefully(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    conversations_dir = tmp_path / "conversations"
    conversations_dir.mkdir()

    monkeypatch.setattr(config, "get_allowed_tools", lambda: {"detect_books"})

    error = ServiceUnavailableError(
        message="High demand. Please retry later.",
        llm_provider="vertex_ai",
        model="gemini-3-flash-preview",
    )

    def fail_detect(*args, **kwargs):
        raise error

    monkeypatch.setattr("backend.app.services.assistant.detect_books", fail_detect)
    monkeypatch.setattr(
        "backend.app.services.assistant.completion",
        lambda **kwargs: _FakeCompletionResponse("should not run"),
    )

    image_path = tmp_path / "book.jpg"
    image_path.write_bytes(b"fake")

    state, books, logs = run_assistant_turn(
        conversations_dir,
        60,
        message="Scan shelf",
        image_paths=[image_path],
        user_id=1,
    )

    assert books == []
    assert logs == []
    assistant_message = state.messages[-1]["content"]
    assert "503 Service Unavailable" in assistant_message
    assert "High demand" in assistant_message


def test_run_assistant_turn_executes_tool_calls(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    conversations_dir = tmp_path / "conversations"
    conversations_dir.mkdir()
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)
        conn.execute(
            (
                "INSERT INTO users "
                "(id, email, password_hash, password_salt, is_verified) "
                "VALUES (?, ?, ?, ?, 1)"
            ),
            (1, "seed@example.com", "hash", "salt"),
        )
        conn.commit()

    monkeypatch.setenv("CHROLLO_DB_PATH", str(db_path))
    monkeypatch.setattr(config, "get_allowed_tools", lambda: {"add_books"})
    responses = [
        _FakeCompletionWithTools(
            None,
            [
                {
                    "function": {
                        "name": "add_books",
                        "arguments": {
                            "books": [{"title": "Tool Book", "author": "Assistant"}]
                        },
                    }
                }
            ],
        ),
        _FakeCompletionResponse("Added book"),
    ]

    def fake_completion(**kwargs):
        return responses.pop(0)

    monkeypatch.setattr("backend.app.services.assistant.completion", fake_completion)

    state, books, logs = run_assistant_turn(
        conversations_dir,
        60,
        message="Add a book",
        image_paths=[],
        user_id=1,
    )

    assert logs[0]["tool"] == "add_books"
    assert books[0].title == "Tool Book"
    assert state.messages[-1]["content"] == "Added book"


def test_run_assistant_turn_executes_tool_calls_from_object_response(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    conversations_dir = tmp_path / "conversations"
    conversations_dir.mkdir()
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)
        conn.commit()

    monkeypatch.setenv("CHROLLO_DB_PATH", str(db_path))
    monkeypatch.setattr(config, "get_allowed_tools", lambda: {"list_books"})

    tool_call = SimpleNamespace(
        function=SimpleNamespace(name="list_books", arguments="{}")
    )

    def fake_completion(**kwargs):
        return responses.pop(0)

    responses = [
        SimpleNamespace(
            choices=[
                SimpleNamespace(
                    message=SimpleNamespace(content=None, tool_calls=[tool_call])
                )
            ]
        ),
        _FakeCompletionResponse("Here are your books"),
    ]

    monkeypatch.setattr("backend.app.services.assistant.completion", fake_completion)

    state, books, logs = run_assistant_turn(
        conversations_dir,
        60,
        message="List my books",
        image_paths=[],
        user_id=1,
    )

    assert state.messages[-1]["content"] == "Here are your books"
    assert books == []
    assert logs[0]["tool"] == "list_books"


def test_run_assistant_turn_tool_loop_executes_then_replies(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    conversations_dir = tmp_path / "conversations"
    conversations_dir.mkdir()
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)
        conn.execute(
            (
                "INSERT INTO users "
                "(id, email, password_hash, password_salt, is_verified) "
                "VALUES (?, ?, ?, ?, 1)"
            ),
            (1, "seed@example.com", "hash", "salt"),
        )
        conn.commit()

    monkeypatch.setenv("CHROLLO_DB_PATH", str(db_path))
    monkeypatch.setattr(config, "get_allowed_tools", lambda: {"add_books"})

    responses = [
        _FakeCompletionWithTools(
            None,
            [
                {
                    "function": {
                        "name": "add_books",
                        "arguments": {
                            "books": [{"title": "Loop Book", "author": "Assistant"}]
                        },
                    }
                }
            ],
        ),
        _FakeCompletionResponse("Done!"),
    ]

    def fake_completion(**kwargs):
        return responses.pop(0)

    monkeypatch.setattr("backend.app.services.assistant.completion", fake_completion)

    state, books, logs = run_assistant_turn(
        conversations_dir,
        60,
        message="Add a book",
        image_paths=[],
        user_id=1,
    )

    assert logs[0]["tool"] == "add_books"
    assert books[0].title == "Loop Book"
    assert state.messages[-1]["content"] == "Done!"


def test_run_assistant_turn_tool_loop_caps_iterations(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    conversations_dir = tmp_path / "conversations"
    conversations_dir.mkdir()
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)
        conn.execute(
            (
                "INSERT INTO users "
                "(id, email, password_hash, password_salt, is_verified) "
                "VALUES (?, ?, ?, ?, 1)"
            ),
            (1, "seed@example.com", "hash", "salt"),
        )
        conn.commit()

    monkeypatch.setenv("CHROLLO_DB_PATH", str(db_path))
    monkeypatch.setattr(config, "get_allowed_tools", lambda: {"list_books"})

    def fake_completion(**kwargs):
        return _FakeCompletionWithTools(
            None,
            [{"function": {"name": "list_books", "arguments": {}}}],
        )

    monkeypatch.setattr("backend.app.services.assistant.completion", fake_completion)

    state, books, logs = run_assistant_turn(
        conversations_dir,
        60,
        message="List my books",
        image_paths=[],
        user_id=1,
    )

    assert len(logs) == 1
    assert state.messages[-1]["content"] == (
        "I already listed your books. Ask for a refresh if needed."
    )


def test_run_assistant_turn_blocks_successive_list_books_calls(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    conversations_dir = tmp_path / "conversations"
    conversations_dir.mkdir()
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)
        conn.execute(
            (
                "INSERT INTO users "
                "(id, email, password_hash, password_salt, is_verified) "
                "VALUES (?, ?, ?, ?, 1)"
            ),
            (1, "seed@example.com", "hash", "salt"),
        )
        conn.commit()

    monkeypatch.setenv("CHROLLO_DB_PATH", str(db_path))
    monkeypatch.setattr(config, "get_allowed_tools", lambda: {"list_books"})

    responses = [
        _FakeCompletionWithTools(
            None,
            [{"function": {"name": "list_books", "arguments": {}}}],
        ),
        _FakeCompletionWithTools(
            None,
            [{"function": {"name": "list_books", "arguments": {}}}],
        ),
    ]

    def fake_completion(**kwargs):
        return responses.pop(0)

    monkeypatch.setattr("backend.app.services.assistant.completion", fake_completion)

    state, books, logs = run_assistant_turn(
        conversations_dir,
        60,
        message="List my books",
        image_paths=[],
        user_id=1,
    )

    assert len(logs) == 1
    assert books == []
    assert "list" in state.messages[-1]["content"].lower()


def test_run_assistant_turn_skips_tool_calls_with_string_arguments(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    conversations_dir = tmp_path / "conversations"
    conversations_dir.mkdir()
    db_path = tmp_path / "library.db"
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema)
        conn.execute(
            (
                "INSERT INTO users "
                "(id, email, password_hash, password_salt, is_verified) "
                "VALUES (?, ?, ?, ?, 1)"
            ),
            (1, "seed@example.com", "hash", "salt"),
        )
        conn.commit()

    monkeypatch.setenv("CHROLLO_DB_PATH", str(db_path))
    monkeypatch.setattr(config, "get_allowed_tools", lambda: {"add_books"})
    monkeypatch.setattr(
        "backend.app.services.assistant.completion",
        lambda **kwargs: _FakeCompletionWithTools(
            "Added book",
            [
                {
                    "function": {
                        "name": "add_books",
                        "arguments": json.dumps(
                            {"books": [{"title": "Tool Book", "author": "Assistant"}]}
                        ),
                    }
                }
            ],
        ),
    )

    state, books, logs = run_assistant_turn(
        conversations_dir,
        60,
        message="Add a book",
        image_paths=[],
        user_id=1,
    )

    assert logs == []
    assert books == []
    assert state.messages[-1]["content"] == "Added book"


def test_run_assistant_turn_registers_tools_with_llm(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    conversations_dir = tmp_path / "conversations"
    conversations_dir.mkdir()

    captured: dict[str, object] = {}

    def fake_completion(**kwargs):
        captured.update(kwargs)
        return _FakeCompletionResponse("Assistant reply")

    monkeypatch.setattr(
        config,
        "get_allowed_tools",
        lambda: {"add_books", "list_books", "find_duplicates"},
    )
    monkeypatch.setattr("backend.app.services.assistant.completion", fake_completion)

    run_assistant_turn(
        conversations_dir,
        60,
        message="What is in my library?",
        image_paths=[],
        user_id=1,
    )

    tools_payload = captured.get("tools")
    assert isinstance(tools_payload, list)
    tool_names = {tool.get("function", {}).get("name") for tool in tools_payload}
    assert {"add_books", "list_books", "find_duplicates"}.issubset(tool_names)
    assert captured.get("tool_choice") == "auto"


def test_run_assistant_turn_logs_tool_call_debug(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    conversations_dir = tmp_path / "conversations"
    conversations_dir.mkdir()

    monkeypatch.setattr(
        config,
        "get_allowed_tools",
        lambda: {"add_books", "list_books", "find_duplicates"},
    )
    monkeypatch.setattr(
        "backend.app.services.assistant.completion",
        lambda **kwargs: _FakeCompletionResponse("Assistant reply"),
    )

    with caplog.at_level("DEBUG"):
        run_assistant_turn(
            conversations_dir,
            60,
            message="List my books",
            image_paths=[],
            user_id=1,
        )

    assert "assistant completion" in caplog.text
    assert "tools=3" in caplog.text


def test_load_system_prompt_caches_prompt(tmp_path: Path) -> None:
    prompt_path = tmp_path / "assistant.md"
    prompt_path.write_text("first", encoding="utf-8")

    assistant._PROMPT_PATH = prompt_path
    assistant._SYSTEM_PROMPT_CACHE = None

    first = assistant._load_system_prompt()
    prompt_path.write_text("second", encoding="utf-8")
    second = assistant._load_system_prompt()

    assert first == "first"
    assert second == "first"
