# Chrollo 📚✨

Chrollo is a local-first library organizer with a friendly AI assistant — built to turn messy shelves into a clean, searchable catalog.

## What it does ✅

- 📸 Scan library images to detect books, including from spines!
- 🧠 Auto-detect ISBNs when possible
- 📝 Review draft results before saving
- 🧹 Bulk edit metadata like status, tags, and genres
- 💬 Chat with the assistant about your library and updates

## Quick start 🚀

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

## Auth modes 🔐

The backend is the source of truth for auth mode and the frontend reads it from `/api/config` on startup.

- `AUTH_MODE=disabled` (default): no login/signup UI, a local user/session is bootstrapped on `/api/auth/me`, and `PASSWORD_PEPPER` is not required.
- `AUTH_MODE=enabled` + `AUTH_VERIFICATION_REQUIRED=false`: signup/login immediately authenticate and verification is skipped; `PASSWORD_PEPPER` is required.
- `AUTH_MODE=enabled` + `AUTH_VERIFICATION_REQUIRED=true`: signup returns a verification token response and login requires verified users.

## Configuration ⚙️

See `backend/.env.example` for the full list. Common knobs:

- `LLM_API_KEY` (required unless `LOCAL_LLM_URL` is set)
- `PASSWORD_PEPPER` (required when `AUTH_MODE=enabled`)
- `AUTH_MODE` (`disabled` or `enabled`)
- `AUTH_VERIFICATION_REQUIRED` (`true` or `false`)
- `DB_PATH`, `UPLOADS_DIR`, `CONVERSATIONS_DIR`, `COVERS_DIR`
- `FRONTEND_BASE_URL`, `ASSISTANT_MODEL`, `ALLOWED_TOOLS`
- `SESSION_TTL_SECONDS`, `VERIFICATION_TTL_SECONDS`, `RESET_TTL_SECONDS`, `CONVERSATION_TTL_SECONDS`

## Limitations / WIP 🧪

- Verification tokens are surfaced in API responses instead of email delivery.
- Logout UI is not implemented; sessions are server-managed.
- Email delivery, password reset UX, and richer assistant tools remain unfinished.
- Filter/sort in library are non-functional currently.
