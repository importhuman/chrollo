# Assistant Tool Loop Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a bounded tool loop (max 5 iterations) so the assistant can execute multi-step tool calls before returning a final reply.

**Architecture:** Extend `run_assistant_turn` to loop LLM calls when tool calls are present, append tool result messages, and re-call the LLM until it returns a normal response or the iteration limit is reached. Track tool logs/books across iterations and emit a fallback assistant reply when the cap is hit. Add a soft guard that reuses recent `list_books` results unless invalidated by write tools, and hint the model to avoid redundant list calls.

**Tech Stack:** Python, FastAPI, LiteLLM, pytest, SQLite services.

---

### Task 1: Add failing tests for tool loop behavior

**Files:**
- Modify: `backend/tests/test_assistant_service.py`

**Step 1: Write the failing test for a single tool loop iteration**

```python
def test_run_assistant_turn_tool_loop_executes_then_replies(tmp_path, monkeypatch):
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
```

**Step 2: Run test to verify it fails**

Run: `uv run pytest backend/tests/test_assistant_service.py::test_run_assistant_turn_tool_loop_executes_then_replies -v`
Expected: FAIL because the assistant does not loop back for the second response yet.

**Step 3: Write the failing test for max-iteration fallback**

```python
def test_run_assistant_turn_tool_loop_caps_iterations(tmp_path, monkeypatch):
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

    assert len(logs) == 5
    assert state.messages[-1]["content"]
    assert "couldn't complete" in state.messages[-1]["content"].lower()
```

**Step 4: Run test to verify it fails**

Run: `uv run pytest backend/tests/test_assistant_service.py::test_run_assistant_turn_tool_loop_caps_iterations -v`
Expected: FAIL because the cap and fallback reply are not implemented yet.

**Step 5: Commit**

```bash
git add backend/tests/test_assistant_service.py
git commit -m "test: cover assistant tool loop behavior"
```

---

### Task 2: Implement the bounded tool loop in assistant service

**Files:**
- Modify: `backend/app/services/assistant.py`

**Step 1: Implement the loop with a max iteration constant**

```python
MAX_TOOL_TURNS = 5

def _run_tool_loop(...):
    iterations = 0
    response = None
    tool_calls = []
    assistant_reply = ""
    while iterations < MAX_TOOL_TURNS:
        response = _call_assistant_llm(...)
        assistant_message = response.choices[0].message
        tool_calls = ...
        assistant_reply = _coerce_message_content(assistant_message.content)
        if not tool_calls:
            break
        tool_logs, tool_messages, tool_books = _dispatch_tool_calls(...)
        # extend logs/books and append tool messages to llm_messages
        iterations += 1
    if tool_calls:
        assistant_reply = _compose_error_reply("Tool loop limit reached")
```

**Step 2: Add a soft guard to reuse recent list_books results**

```python
def _latest_list_books_cache(tool_logs):
    # find most recent list_books tool log

def _invalidate_list_cache_on_write(tool_logs):
    # if add_books/update_books/delete_books appeared after list_books, ignore cache

def _list_books_guard_prompt(cache):
    return "You already have a recent list_books result; avoid calling list_books unless user requests a refresh."
```

Update the initial `llm_messages` to include the guard hint when the cache is valid.

**Step 3: Run tests for the new loop**

Run: `uv run pytest backend/tests/test_assistant_service.py::test_run_assistant_turn_tool_loop_executes_then_replies -v`
Expected: PASS.

Run: `uv run pytest backend/tests/test_assistant_service.py::test_run_assistant_turn_tool_loop_caps_iterations -v`
Expected: PASS.

**Step 4: Run targeted assistant service tests**

Run: `uv run pytest backend/tests/test_assistant_service.py -v`
Expected: PASS.

**Step 5: Commit**

```bash
git add backend/app/services/assistant.py
git commit -m "feat: add bounded assistant tool loop"
```

---

### Task 3: End-to-end verification

**Files:**
- None

**Step 1: Run backend checks**

Run: `make check`
Expected: PASS.

**Step 2: Commit any verification-related updates if required**

```bash
git status -sb
```

If changes exist (unexpected), stop and review before committing.
