# Chrollo: High-Level Implementation Roadmap

This document outlines the phased development plan for the Chrollo library organization app.

## Phase 1: Core CLI Prototype (No UI/DB)
- **Goal**: Verify that LiteLLM can accurately extract book data from images.
- **Backend**: Implement `llm_service.py` with a hardcoded System Prompt (Agentic approach).
- **Interface**: A CLI script that takes an image path as input and logs JSON output of detected books.

## Phase 2: Persistence Layer
- **Goal**: Save detected data locally.
- **Database**: Initialize SQLite using raw SQL via `sqlite3`.
- **Logic**: Update Phase 1 script to save JSON output into the `books` table automatically.

## Phase 3: Agentic Interface & Rough UI
- **Goal**: Create the interactive loop.
- **Frontend**: Basic React chat interface with an attachment button.
- **Agentic Logic**: The backend combines a System Prompt with dynamic User Input and Image attachments.
- **Workflow**: Provide a review UI for detected books (with blanks for partial data) unless the user explicitly skips review.

## Phase 4: Verification & Polished UI
- **Goal**: Improve data quality and UX.
- **Enrichment**: Use external APIs (e.g., OpenLibrary) to verify books and assign ISBNs.
- **UI Polish**: Implement status colors (Green = Verified, Red = Review Needed).

## Phase 5: Multi-User & Security
- **Goal**: Support multiple accounts.
- **Database**: Add `users` table and link `books` via `user_id`. Expand connection pooling logic.
- **Auth**: Implement secure login/session management and signup UI.
- **Task 0**: Set up the `phase-5` worktree and move the frontend tooling to Bun (completed; see docs/plans/2026-02-07-phase-5-implementation-plan.md for the walkthrough).
- **Next steps**: Progress through Tasks 1–11 in the Phase 5 implementation plan to add the auth/data/API surface described in Phase 5 and ensure each Task is logged in PROGRESS.md.

### Phase 5 Checklist
- [x] Task 0: Worktree setup + Bun migration
- [x] Task 1: Multi-user tables + user_id ownership columns
- [x] Task 2: Auth config + Argon2 hashing helpers
- [x] Task 3: Auth DAL (users/sessions/tokens)
- [ ] Task 4: Auth API endpoints + schemas
- [ ] Task 4b: Frontend auth screens (minimal)
- [ ] Task 4c: Frontend auth screens (polish)
- [ ] Task 5: Require auth and scope data by user
- [ ] Task 5b: Strict metadata rules + UI options
- [ ] Task 6: Verification flow + enrichment status messaging
- [ ] Task 7: Cover download pipeline + static serving
- [ ] Task 8: UI view selector and library tiles
- [ ] Task 9: Assistant tool expansion
- [ ] Task 10: Rate limiting + observability
- [ ] Task 11: Real email delivery setup
