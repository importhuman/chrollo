# Chatbot Messaging Plan
I'm using the writing-plans skill to create this implementation plan.

# Chatbot Messaging Plan

> REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

> **Goal:** Turn `/api/assistant` into a chat-aware endpoint that accepts text prompts, forwards them through the existing tool pipeline, and persists the resulting conversation history so the UI can support real back-and-forth dialogue even without uploaded images.

**Architecture:** Extend the FastAPI assistant handler (`/api/assistant`) and `run_assistant_turn` so they take sanitized text input, persist it inside `ConversationState`, and still allow allowed tools to run (text-only prompts can trigger tools, even if a specific tool like `detect_books` later errors without an image). Keep the middleware and persistence helpers aligned, then adjust the React chat UI/tests so users can send plain text messages while the assistant continues to surface tool outputs and books.
**Tech Stack:** FastAPI request handlers, Pydantic payloads, security middleware, assistant services backed by SQLite persistence, React/Vite frontend with Tailwind, Vitest + user-event for UI flows, and `pytest` for backend logic.
---

### Task 1: Backend request plumbing

**Files:**
- Modify: `backend/app/main.py`, `backend/app/services/assistant.py`, `backend/app/middleware/security.py`
- Test: `backend/tests/test_api.py`, `backend/tests/test_security.py`

**Step 1: Accept `message` form data even when no files are attached.**
- Update `create_app`/`/api/assistant` to parse an optional `message` string, defaulting to `""` when absent.
- Sanitize the text exactly as before and pass it into `run_assistant_turn` so every invocation records user intent.

**Step 2: Persist the sanitized message along with the conversation state.**
- Let `ConversationState` store the latest message text and ensure `_write_state` in `services/conversations.py` still serializes clean data.

**Step 3: Keep the security middleware unchanged but add coverage for text-only flows.**
- Add a `test_security` scenario that posts only `message="hello"` and mocks `run_assistant_turn`, ensuring tool logs are still validated.

**Step 4: Expand `test_api` assistant coverage.**
- Add a test posting `data={"message": "Status"}` with no files, mock tool response (empty `tool_logs`), and assert the response body + conversation persistence behave as expected.

**Step 5: Run `make check` to verify backend lint/typecheck/tests success before moving on.**

### Task 2: Assistant service behavior

**Files:**
- Modify: `backend/app/services/assistant.py`, `backend/app/services/conversations.py` (if necessary)
- Test: `backend/tests/test_assistant_service.py`

**Step 1: Handle message-only turns.**
- Allow `run_assistant_turn` to accept an empty `image_paths` list alongside a non-empty message, skipping tool invocation while still producing the assistant replies/messages structure.

**Step 2: Keep tools available for text prompts.**
- Do not block future tool usage when only text arrives; tools should still be callable, even if `detect_books` fails gracefully without an image.

**Step 3: Update the assistant service test to cover serialization when saving the conversation after a text-only turn.**

### Task 3: Frontend chat UX

**Files:**
- Modify: `frontend/src/components/UnifiedChat.tsx` (or equivalent message input), `frontend/src/App.tsx`
- Update: `frontend/src/types.ts` if request/response interfaces shift
- Test: `frontend/src/App.test.tsx`

**Step 1:** Allow the chat form to submit text alone; remove the requirement to attach images when sending a message.

**Step 2:** Ensure `handleScan` packages the message regardless of attachments and that helper text communicates the new capability (e.g., “Ask a question or scan a shelf”).

**Step 3:** Add Vitest coverage for submitting text-only prompts, stubbing `/api/assistant` to return tool/book data, verifying the chat updates, and ensuring “Review & Save” still shows when books appear.

### Task 4: Documentation + progress

**Files:**
- Modify: `PROGRESS.md`
- (Optional) Add a short note in `docs/plans/<date>-chatbot-messaging.md` (this file) referencing the final verification steps.

**Steps:**
- After implementation, append a 2026-02-XX entry describing the new text prompt support and the verification commands (`make check`).

### Verification

1. After each task/run, execute `make check` (runs backend lint + tests, frontend lint/type-check/test) to keep the stack green.
2. Confirm Vitest no longer emits the previous sidebar warning and that the new text-only test(s) pass.

**Question before implementing:** Should we add a lightweight “Ask me anything” hint near the chat input so users know they can send text without files, or is the existing CTA (“Describe the image”) acceptable for now?**
