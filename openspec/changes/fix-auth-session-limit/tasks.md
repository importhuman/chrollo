## 1. Backend session turnover

- [ ] 1.1 Inspect the existing auth login and session persistence flow to identify the current session-cap enforcement and invalidation primitives.
- [ ] 1.2 Add or update backend tests first for login below the limit, login at 4 active sessions, oldest-session eviction, and rejected follow-up requests from the evicted session.
- [ ] 1.3 Update backend login handling to invalidate the oldest active session before creating a new one when the user is already at the 4-session cap.
- [ ] 1.4 Ensure active-session queries and invalidation logic preserve a maximum of 4 active sessions after successful login.

## 2. Client-visible sanitization

- [ ] 2.1 Add or update tests covering that session-limit-related client-visible responses and UI messages do not expose raw internal identifiers.
- [ ] 2.2 Update backend/frontend auth error handling so session-limit behavior remains user-safe and does not leak numeric user IDs or similar internal identifiers.

## 3. Verification and completion

- [ ] 3.1 Run the relevant backend/frontend test targets through red/green TDD until the new coverage passes.
- [ ] 3.2 Run existing coverage target(s), confirm no regression, and update the baseline via the existing Makefile target.
- [ ] 3.3 Run `make check` and confirm the full repository verification passes before implementation sign-off.
