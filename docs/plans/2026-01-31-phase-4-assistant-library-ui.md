# Phase 4 (Assistant + Library UI) Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the Phase 3 “scan + review” app with a tool-first AI assistant and a richer library UI (CRUD + statuses/tags/notes), plus a PoC for ISBN/metadata enrichment, while keeping strong guardrails against prompt injection.

**Architecture:** Backend hosts the LLM orchestration and all library “tools” (reads/writes), persisting conversation state server-side with a 24h TTL; frontend renders two primary surfaces (Library, AI Assistant) with an auto-collapsible conversation sidebar and an ephemeral edit surface triggered only when the assistant asks for changes.

**Tech Stack:** FastAPI + LiteLLM + Pydantic + SQLite (raw SQL), React + Vite + TypeScript + Tailwind + Vitest.

---

### High-level goals (Phase 4 scope)
- PoC first: book enrichment/verification + optional ISBN attachment (handle ambiguity/failures; decide what gets persisted and when)
- UI overhaul: only two primary surfaces: `Library` and `AI Assistant`; remove the permanently visible review panel
- Conversational review/confirm flow: the assistant presents detected/proposed books inline in chat and asks the user to either `Confirm add` or `Make changes`; only if the user chooses `Make changes`, trigger an ephemeral edit UI (drawer/modal/etc. TBD)
- AI Assistant v2 (tool-first): full chatbot that can ingest 1..N images per turn and text “add books …”; it proposes adds/edits, can optionally enrich/attach ISBN, and applies changes only after explicit confirmation
- Library tools & capabilities: grounded queries over the SQLite library (duplicates, counts, topical questions, series-ish queries) + tool-driven actions (add/edit/delete/status/tags/notes/ISBN)
- Recommendations: LLM-native reasoning allowed, but if the request depends on library context (“unfamiliar to me”), the assistant must call tools to ground constraints (owned books, topics, etc.)
- Library feature upgrades: edit/delete; optional ISBN; notes; status workflow (reading/next/completed/abandoned/lent/borrowed); customizable tag categories with sane defaults
- Conversation state + UX: hybrid state where backend owns canonical transcript/tool logs with 24h TTL; UI has an auto-collapsible conversation sidebar list; refresh starts a new conversation automatically; selecting an older conversation continues it and refreshes TTL
- Security posture: strict tool allowlist; no arbitrary SQL/command execution; no revealing code/system prompts/DB schema; validate tool inputs; design with future multi-user isolation in mind
- Explicit TODO (deferred): nudging users back when they go off-topic beyond books/authors

---

### Process Guidance
- After each task completes, update `PROGRESS.md` in both sections (Phase 4 roadmap checklist + today's IST log, newest entry first).
- Every task must run the verification suite (`make format && make lint && make test && npm --prefix frontend run build`) as the final validation before committing the related work.

---

### Task 0: Worktree + baseline verification
**Files:**
- Create: none
- Modify: none
- Test: none

**Step 1: Create the dedicated worktree**
- Run `git worktree add -b feat/phase-4-assistant-library main ../chrollo-phase-4` and confirm the working tree is clean.

**Step 2: Baseline verification**
- Run `make install && make format && make lint && make test && npm --prefix frontend run build` from the new worktree to anchor a clean slate.

**Step 3: Record progress**
- Add a Phase 4 Task 0 entry to both the roadmap checklist and today's IST log in `PROGRESS.md` describing the baseline verification.

**Step 4: Commit setup**
- `git add PROGRESS.md` followed by `git commit -m "chore: setup Phase 4 worktree"` once the baseline and plan are in place (verification suite already run in Step 2).

---

### Task 1: PoC for enrichment + ISBN detection
**Files:**
- Create: `backend/app/services/enrichment.py`
- Modify: `backend/app/services/detection.py`, `backend/app/services/persistence.py`, `backend/tests/test_detection_service.py`, `backend/tests/test_persistence_service.py`
- Test: `backend/tests/test_enrichment_service.py`, `backend/tests/test_persistence_service.py`

**Step 1: Write the failing enrichment test**
- Assert that `enrich_book(title, author)` consults an external catalog, returns normalized metadata, and attaches ISBN when available.

**Step 2: Run the targeted test**
- `uv run pytest backend/tests/test_enrichment_service.py -k enrich_book -v` (expect failure because the service does not exist).

**Step 3: Implement the PoC enrichment service**
- Add `enrich_books` that calls a catalog client (try https://github.com/internetarchive/openlibrary-client first), normalizes matches, flags confidence, and gracefully handles ambiguous or title-only inputs.

**Step 4: Run verification suite**
- `make format && make lint && make test && npm --prefix frontend run build` (this includes the newly added enrichment tests).

**Step 5: Commit**
- `git add backend/app/services/enrichment.py backend/tests/test_enrichment_service.py backend/tests/test_persistence_service.py` and run `git commit -m "feat: add enrichment PoC"`.

---

### Task 2: Conversation state + TTL enforcement
**Files:**
- Create: `backend/app/services/conversations.py`, extend `backend/app/schemas.py`, add `backend/tests/test_conversations.py`
- Modify: `backend/app/main.py`, `backend/app/config.py`, `backend/tests/test_api.py`
- Test: `backend/tests/test_conversations.py`, `backend/tests/test_api.py`

**Step 1: Write failing conversation lifecycle tests**
- Ensure a POST to `/api/assistant` creates a `data/conversations/<id>.json` with `expires_at = now + 24h`, rejects expired IDs, and refreshes TTL on reuse.

**Step 2: Run the conversation tests**
- `uv run pytest backend/tests/test_conversations.py -v` (and confirm failure).

**Step 3: Implement the conversation service**
- Provide helpers for create/load/refresh/delete, enforce TTL cleanup, and expose the conversation state to the assistant endpoint (without trusting client-supplied history).

**Step 4: Run verification suite**
- `make format && make lint && make test && npm --prefix frontend run build`.

**Step 5: Commit**
- `git add backend/app/services/conversations.py backend/app/schemas.py backend/tests/test_conversations.py` and `git commit -m "feat: add conversation TTL"`.

---

### Task 3: Tool-first assistant + multi-image ingestion
**Files:**
- Create: `backend/app/services/assistant.py`, add tool-related models in `backend/app/schemas.py`, extend `frontend/src/api.ts`
- Modify: `backend/app/main.py`, `backend/app/services/detection.py`, `frontend/src/components/AgenticScanForm.tsx`, `frontend/src/hooks/useBooks.ts`, remove/replace `frontend/src/components/ReviewDraftPanel.tsx`
- Test: `backend/tests/test_api.py`, `frontend/src/App.test.tsx`

**Step 1: Write failing assistant endpoint test**
- Expect POST `/api/assistant` to accept optional conversation_id, multiple images, and return a proposed book list after invoking detection for each upload.

**Step 2: Run the backend + frontend tests**
- `uv run pytest backend/tests/test_api.py -k assistant -v`
- `npm --prefix frontend run test -- App`

**Step 3: Implement the assistant orchestration**
- Backend handles tool calls, stores proposed changes, logs tool transcripts, and returns the structured assistant response; frontend updates to use the new endpoint and drops the permanent review panel.

**Step 4: Run verification suite**
- `make format && make lint && make test && npm --prefix frontend run build`.

**Step 5: Commit**
- Stage affected files and run `git commit -m "feat: tool-first assistant"`.

---

### Task 4: Library CRUD + statuses/tags/notes
**Files:**
- Create: updated `backend/sql/schema.sql`, `backend/app/services/library.py`, `backend/tests/test_library_service.py`
- Modify: `backend/app/database.py`, `backend/app/services/persistence.py`, `frontend/src/types.ts`, `frontend/src/hooks/useBooks.ts`, `frontend/src/components/CurrentBooks.tsx`
- Test: `backend/tests/test_library_service.py`, `frontend/src/App.test.tsx`

**Step 1: Write failing CRUD/status test**
- Ensure the schema includes `isbn`, `notes`, and `tags` (stored as JSON), and service methods for edit/delete/status/tags/notes operations fail initially.

**Step 2: Run the library tests**
- `uv run pytest backend/tests/test_library_service.py -v`

**Step 3: Implement schema + service updates**
- Add the new columns to `books`, persist optional ISBN/notes/tags, expose queries for filtering by status/tags, and show statuses/notes/tags in the frontend.

**Step 4: Run verification suite**
- `make format && make lint && make test && npm --prefix frontend run build`.

**Step 5: Commit**
- `git add backend/sql/schema.sql backend/app/services/library.py frontend/src/components/CurrentBooks.tsx` and `git commit -m "feat: expand library schema"`.

---

### Task 5: Frontend UX overhaul + ephemeral edit surface
**Files:**
- Create: `frontend/src/components/AssistantChat.tsx`, `frontend/src/components/ConversationSidebar.tsx`, `frontend/src/components/EditsDrawer.tsx`, refresh `frontend/src/App.css`
- Modify: `frontend/src/App.tsx`, `frontend/src/components/AgenticScanForm.tsx`, `frontend/src/components/CurrentBooks.tsx`, `frontend/src/hooks/useBooks.ts`, `frontend/src/App.test.tsx`
- Test: `frontend/src/App.test.tsx`, `frontend/src/components/AssistantChat.test.tsx`

**Step 1: Write failing UI tests for the new layout**
- Assert the app renders Library + Assistant surfaces, includes an auto-collapsible sidebar, and only shows the transient edit surface when the assistant asks for changes.

**Step 2: Run the Vitest suite**
- `npm --prefix frontend run test -- App AssistantChat`

**Step 3: Implement the UI overhaul**
- Replace the ReviewDraftPanel with the AssistantChat + conversation sidebar, ensure edits surface is ephemeral, and polish the visual design per the refreshed brief.

**Step 4: Run verification suite**
- `make format && make lint && make test && npm --prefix frontend run build`.

**Step 5: Commit**
- `git add frontend/src/components/AssistantChat.tsx frontend/src/App.tsx frontend/src/App.css` and `git commit -m "feat: redesign frontend"`.

---

### Task 6: Security guardrails + tool allowlist
**Files:**
- Create: `backend/app/middleware/security.py`, `backend/tests/test_security.py`
- Modify: `backend/app/services/assistant.py`, `backend/app/main.py`, `frontend/src/api.ts`
- Test: `backend/tests/test_security.py`

**Step 1: Write failing security tests**
- Ensure the assistant rejects unapproved tool calls, cannot inject SQL, and never exposes schema/system instructions.

**Step 2: Run security tests**
- `uv run pytest backend/tests/test_security.py -v`

**Step 3: Implement allowlist enforcement**
- Enforce a strict tool list, sanitize inputs, and log disallowed attempts at the middleware level.

**Step 4: Run verification suite**
- `make format && make lint && make test && npm --prefix frontend run build`.

**Step 5: Commit**
- `git add backend/app/middleware/security.py backend/tests/test_security.py` and `git commit -m "feat: lock down assistant"`.

---

### Task 7: Design review + polish
**Files:**
- Create/Modify: TBD visual assets or style adjustments (capture decisions in the design review notes)
- Test: None specific (visual verification by QA)

**Step 1: Conduct the design review**
- Review the new layout, capture required tweaks, and decide on any additional CSS/component adjustments.

**Step 2: Implement the agreed-upon visual tweaks**
- Refresh theme/colors/layout as needed; keep the conversation sidebar + Library surfaces consistent across breakpoints.

**Step 3: Run verification suite**
- `make format && make lint && make test && npm --prefix frontend run build`.

**Step 4: Commit**
- Stage relevant CSS/component files and `git commit -m "chore: polish design"`.

---

### Task 8: Testing, docs, and onboarding notes
**Files:**
- Modify: `README.md`, `AGENTS.md`, `backend/tests/__init__.py` (if needed), `frontend/src/App.test.tsx`
- Test: `make format`, `make lint`, `make test`, `npm --prefix frontend run build`

**Step 1: Update the README**
- Document the new assistant flow, conversation sidebar, TTL rules, PoC expectations, and verification commands.

**Step 2: Refresh AGENTS instructions**
- Align frontend/backend guidance (components, tool contracts, testing) with the Phase 4 architecture.

**Step 3: Run verification suite**
- `make format && make lint && make test && npm --prefix frontend run build`.

**Step 4: Commit docs**
- `git add README.md AGENTS.md` and `git commit -m "docs: update Phase 4 guidance"`.

---

Plan complete and saved to `docs/plans/2026-01-31-phase-4-assistant-library-ui.md`. Two execution options:

1. Subagent-Driven (this session) – dispatch fresh subagents per task, review between tasks, fast iteration (REQUIRED SUB-SKILL: superpowers:subagent-driven-development)
2. Parallel Session (separate) – open a new session/worktree to execute the plan (REQUIRED SUB-SKILL: superpowers:executing-plans)

Which approach?
