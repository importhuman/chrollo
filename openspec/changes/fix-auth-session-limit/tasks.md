## 1. Backend session turnover

- [x] 1.1 Inspect the existing auth login and session persistence flow to identify the current session-cap enforcement and invalidation primitives.
- [x] 1.2 Add or update backend tests first for login below the limit, login at 4 active sessions, oldest-session eviction, and rejected follow-up requests from the evicted session.
- [x] 1.3 Update backend login handling to invalidate the oldest active session before creating a new one when the user is already at the 4-session cap.
- [x] 1.4 Ensure active-session queries and invalidation logic preserve a maximum of 4 active sessions after successful login.

## 2. Client-visible sanitization

- [x] 2.1 Add or update tests covering that session-limit-related client-visible responses and UI messages do not expose raw internal identifiers.
- [x] 2.2 Update backend/frontend auth error handling so session-limit behavior remains user-safe and does not leak numeric user IDs or similar internal identifiers.

## 3. Verification and completion

- [x] 3.1 Run the relevant backend/frontend test targets through red/green TDD until the new coverage passes.
- [x] 3.2 Run existing coverage target(s), confirm no regression, and update the baseline via the existing Makefile target.
- [x] 3.3 Run `make check` and confirm the full repository verification passes before implementation sign-off.
