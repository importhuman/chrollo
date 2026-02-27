# Chrollo

Local-first library organization with a tool-driven assistant.

## Quick start

1. Install dependencies:

```bash
make install
```

2. Initialize the local SQLite database:

```bash
make db-init
```

3. Run backend + frontend in separate terminals:

```bash
make backend-dev
```

```bash
make frontend-dev
```

Backend runs at `http://localhost:8000` and frontend at `http://localhost:5173`.

## Auth modes

The backend is the source of truth for auth mode and the frontend reads it from `/api/config` on startup.

- `AUTH_MODE=disabled` (default): no login/signup UI, a local user/session is bootstrapped on `/api/auth/me`, and `PASSWORD_PEPPER` is not required.
- `AUTH_MODE=enabled` + `AUTH_VERIFICATION_REQUIRED=false`: signup/login immediately authenticate and verification is skipped; `PASSWORD_PEPPER` is required.
- `AUTH_MODE=enabled` + `AUTH_VERIFICATION_REQUIRED=true`: signup returns a verification token response and login requires verified users.

## Configuration

See `backend/.env.example` for the full list. Common knobs:

- `LLM_API_KEY` (required unless `LOCAL_LLM_URL` is set)
- `PASSWORD_PEPPER` (required when `AUTH_MODE=enabled`)
- `AUTH_MODE` (`disabled` or `enabled`)
- `AUTH_VERIFICATION_REQUIRED` (`true` or `false`)
- `DB_PATH`, `UPLOADS_DIR`, `CONVERSATIONS_DIR`, `COVERS_DIR`
- `FRONTEND_BASE_URL`, `ASSISTANT_MODEL`, `ALLOWED_TOOLS`
- `SESSION_TTL_SECONDS`, `VERIFICATION_TTL_SECONDS`, `RESET_TTL_SECONDS`, `CONVERSATION_TTL_SECONDS`

## Phase 4 architecture overview

- `Library` panel: reads current books from `/api/books` and shows metadata-backed fields (`isbn`, `notes`, status/tags in `metadata`).
- `AI Assistant` panel: posts form data to `/api/assistant` with text + optional multi-image uploads.
- Conversation state is server-owned. The backend returns `conversation_id` and `expires_at` on each assistant turn.
- Conversation TTL is 24h by default (`CONVERSATION_TTL_SECONDS` overrides this).
- If a conversation is reused before expiry, TTL is refreshed; expired IDs return HTTP 410.
- For scan turns, detected books are returned and staged as a draft. Persist happens only through `/api/drafts/{draft_id}/persist`.

## Assistant flow (onboarding)

1. Open the app and type a prompt in the assistant input.
2. Optionally attach one or more shelf images.
3. Submit to create or continue a server conversation.
4. Review assistant response and detected books.
5. Click `Review & Save` to edit titles/authors if needed.
6. Save to persist books into SQLite.

Notes:

- Detection runs only when images are present and the prompt implies scanning (or prompt is empty).
- Text-only assistant turns still participate in conversation state and return updated messages.
- Conversation summaries shown in the sidebar are frontend-local recents, while canonical transcripts live in backend conversation files.

## Enrichment PoC

- Enrichment and ISBN attachment are best-effort and may be incomplete or ambiguous.
- Missing ISBN or uncertain metadata should not block persistence.
- Optional network integration tests are gated behind `OPENLIBRARY_NETWORK=1`.

## Limitations / WIP

- Verification tokens are surfaced in API responses instead of email delivery.
- Logout UI is not implemented; sessions are server-managed.
- Email delivery, password reset UX, and richer assistant tools remain unfinished.

## Verification commands

Required before finishing work:

```bash
make format
make lint
make test
bun --cwd frontend run build
```

Helpful focused commands:

```bash
uv run pytest backend/tests/test_api.py -k assistant -v
uv run pytest backend/tests/test_security.py -v
bun --cwd frontend run test -- App
```

Optional live enrichment verification:

```bash
make backend-test-integration
```

## Makefile targets

- `make install`: backend `uv sync` + frontend `bun --cwd frontend install`
- `make format`: backend Ruff format + frontend formatter script
- `make lint`: backend Ruff check + frontend ESLint
- `make test`: backend pytest + frontend Vitest
- `make check`: lint + type-check + tests
