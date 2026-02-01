# Security Guardrails Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Enforce a tool allowlist and basic input sanitization so the assistant endpoint never runs unauthorized tools or echoes dangerous payloads.

**Architecture:** Wrap the FastAPI application with a security middleware that inspects `/api/assistant` responses for disallowed tool usage and defines a compact message sanitizer; keep the assistant orchestration service responsible for flagging any tool-log anomalies before the middleware re-hashes the captured body.

**Tech Stack:** FastAPI middleware, Pydantic/FastAPI handlers, pytest for backend tests, JSON for metadata validation.

---

### Task 1: Middleware + allowlist enforcement

**Files:**
- Create: `backend/app/middleware/security.py`
- Modify: `backend/app/main.py`, `backend/app/config.py`, `backend/app/services/assistant.py`
- Test: `backend/tests/test_security.py`

**Step 1: Write the failing security tests**
```python
def test_assistant_rejects_disallowed_tool(mock_run, api_client):
    mock_run.return_value = (
        ConversationState(...),
        [],
        [{"tool": "evil_detector", "image": "upload.jpg", "books": [], "raw_response": "{}"}],
    )

    response = client.post("/api/assistant", ...)
    assert response.status_code == 403

def test_message_is_sanitized(mock_run, api_client):
    def side_effect(*, message, **kwargs):
        assert '<script>' not in message.lower()
        return (...)

    mock_run.side_effect = side_effect
    client.post("/api/assistant", data={"message": '<script>alert' ...})
```

**Step 2: Run security tests to verify they fail**
Run: `uv run pytest backend/tests/test_security.py -v`
Expected: both tests fail because the middleware/service doesn't exist yet.

**Step 3: Implement middleware, config, and sanitization**
- Add `SecurityMiddleware` that buffers `/api/assistant` responses, deserializes JSON, and returns 403 if `tool_logs` contain names outside `config.get_allowed_tools()`.
- Extend `backend/app/config.py` with `DEFAULT_ALLOWED_TOOLS` + helper; update `create_app()` to register the middleware with that set.
- In `backend/app/services/assistant.py`, add `sanitize_message()` (strip/truncate/escapes `<script>`), apply it before recording user input, and raise a `SecurityException` if any tool log names fall outside allowlist before persistence (so middleware gets clean data).
- Use the middleware to wrap the response content after the endpoint; re-emit a fresh `Response` so FastAPI can still send JSON.

**Step 4: Run the security tests again**
Run: `uv run pytest backend/tests/test_security.py -v`
Expected: PASS and middleware returns 403 when unauthorized tool logs are present.

**Step 5: Commit the guardrail changes**
```bash
git add backend/app/middleware/security.py backend/app/config.py backend/app/services/assistant.py backend/app/main.py backend/tests/test_security.py
git commit -m "feat: lock down assistant tools"
```
