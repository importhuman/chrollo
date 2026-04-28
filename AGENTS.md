# Chrollo

A local-first library organization application.

## General
- For python, use uv to manage the project.
- For typescript and frontend, use bun for managing and running. Other tools like npm, yarn etc. are strictly forbidden.
- Always work in git worktrees. Never work in main branch.
- Use `agent-browser` CLI and skill for browser automation and checking the UI.
- Ensure the following Makefile targets always pass: `check`.
- Always use skills when applicable.
- Use Indian Standard Time (IST) for PROGRESS.md.
    - Most recent dates first.
    - Within each date, most recent task first.
    - Timestamp is not required for a specific task, only the date heading.

## Core Features
- Upload photos of bookshelves or individual books.
- Automated book detection using Multimodal LLMs (Gemini, Claude, etc.).
- Manual verification and editing of detected book lists.
- Local SQLite database for persistent storage.
- Local filesystem storage for uploaded images.

## Tech Stack
- **Backend:** FastAPI, LiteLLM, Pydantic, Raw SQL (SQLite).
- **Frontend:** React, Vite, TypeScript, Tailwind CSS.

## More Python guidelines
- Always close a DB connection.

## Frontend Code Guidelines
- Use and follow skills for guidelines.
- Break large pages into focused components (chat, sidebar, library, draft modal) so each file has one responsibility.
- Prefer shared types/util ties (`frontend/src/types.ts`) for domain models (DetectedBook, PendingDraft, LoadStatus).
- Keep markup semantic (sections/articles) and extract repeated class sets or helpers when reuse grows.
- Ensure box contents never spill outside their container on small viewports; favor wrapping layouts, `min-w-0`, and word-breaking for user-generated text.
- When porting design/theme updates, apply token-based styles end-to-end (including nested controls, empty/loading states, and modal/footer actions) and avoid leaving hardcoded Tailwind color classes mixed with CSS variables.
- Tests should drive the same user flows as the UI (Vitest + user-event) and assert both API calls and rendered states.
- Run the frontend lint/build targets (`bun --cwd frontend run lint/test/build` or `make frontend-*`) before marking work complete.

## Phase 4 Assistant Contracts
- `/api/assistant` is the canonical assistant entrypoint (multipart form: `message`, optional repeated `images`, optional `conversation_id`).
- Backend owns conversation transcripts and tool logs; frontend should treat backend responses as source of truth.
- Respect TTL semantics: expired conversations are invalid (410) and should trigger a new conversation path.
- Persist only through APIs; never read/write directly from/to DB from the frontend.
- Keep tool usage constrained to backend allowlisted tools; do not add arbitrary execution paths.

## Testing and Onboarding Expectations
- Before closing a task, run full verification: `make check`.
- Keep onboarding docs in `README.md` aligned with current assistant flow, TTL behavior, and verification commands.

<!-- SPECKIT START -->
For additional context about technologies to be used, project structure,
shell commands, and other important information, read:
- `specs/001-session-limit-turnover/plan.md`
<!-- SPECKIT END -->
