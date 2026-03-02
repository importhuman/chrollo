# Technical Debt Log

## P1
- **Assistant composer auto-resize** — When typing long messages, the input should expand vertically to show the latest lines instead of staying at 2–3 lines. Cap height at 30vh.
- **Unified view library refresh** — After manual edits or unified view edits, the library UI should reflect the latest data without manual refresh. If needed, add an API re-fetch of `/api/books` on save.
- **Hide tool logs in chat UI** — Tool logs should remain in backend/API responses but should not be rendered as part of the user-visible conversation.
- **pendingDraft UI rendered whenever non-empty books returned** — This causes list_books (and any other book-returning flows) to show the scan UI. Options:
  - Add a `source` field on assistant responses (e.g., `detect_books`, `library`, `manual_add`) and only set `pendingDraft` for `detect_books` or explicit enrichment.
  - Only set `pendingDraft` when `draft_id` is present, requiring draft creation for text flows that should offer review/verify.
  - Introduce an `enrichment_candidate` payload for text-driven flows and set `pendingDraft` only when it exists.
- **Manual book cover lookup** — Manual additions store `assistant://manual` in `images.stored_path`; we should trigger cover lookup for these entries, create the cover file, and then update the image record to the actual cover path once available.
- **Prod compose lacks API proxy** — `docker-compose.yml` runs `vite preview` without a reverse proxy, so `/api` and `/covers` requests won’t reach the backend. Need a prod proxy (nginx/Caddy) or a configurable frontend API base URL.

## P2
- **Review/save CTA falls back when switching conversations** — The pending draft prompt now disappears when the user switches conversations and then returns, because the CTA state is only tracked in localStorage. Capture this in the backend (or in the conversation transcript) so the review/save workflow is consistent across tabs and reloads.
- **Rate limiting + observability** — Add per-user/IP rate limiting for `/api/assistant` and auth endpoints, plus structured request/tool timing logs.
- **Real email delivery setup** — Replace no-op email delivery with a real provider (SMTP or API), wired through config and testable mocks.
- **Revoke oldest session requires revoke token** — `/api/auth/sessions/revoke-oldest` should be an authenticated request that revokes the oldest session without requiring a client-provided revoke token.
- **Change password route accessible while logged out** — `ChangePasswordScreen` is reachable from the unauthenticated flow; gate it behind auth or redirect to reset flow to avoid 401-only UX.

## P3
- **Session cache blocks rolling expiry** — Cache hits do not extend `expires_at`, so active sessions can still hard-expire; refresh TTL on cache hits or update expiry in the background.
- **Session cache race on read** — `_SESSION_CACHE` reads happen without a lock while writes are locked; align reads with locking or use a thread-safe cache to avoid races in multi-threaded servers.
- **Assistant export tool deferred** — Skip JSON export for now; define the export payload schema and add the export tool when the assistant tooling surface stabilizes.
- **LiteLLM provider warning for OpenRouter models** — Using models without an explicit provider prefix (e.g., OpenRouter) triggers repeated debug warnings about missing provider metadata. Consider enforcing provider prefixes or setting `custom_llm_provider` to reduce log noise.
- **Conversation preview text** — Generate a conversation summary based on the first message using the LLM. Show preview text instead of just conversation ID in the sidebar.
- **Empty state design for library** — Add a proper empty state with call-to-action when library has no books.
