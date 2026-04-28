## Why

When `AUTH_MODE=enabled`, the current session-limit behavior blocks the fifth login and returns a client-visible error containing an internal user identifier. This leaks backend details and creates avoidable login failures in a flow that should transparently keep the most recent session active.

## What Changes

- Change authenticated login behavior so a successful login is still issued when the user already has 4 active sessions.
- Automatically invalidate the oldest active session before creating the new session, while preserving the maximum of 4 active sessions.
- Ensure any later request from an evicted session is treated as unauthenticated.
- Remove client-visible leakage of internal identifiers from session-limit handling responses.
- Add regression coverage for below-limit login, at-limit login with eviction, oldest-session turnover, and sanitized client-visible behavior.

## Capabilities

### New Capabilities
- `auth-session-limit-turnover`: Enforces the active-session cap by evicting the oldest active session during login and sanitizing client-visible behavior.

### Modified Capabilities
- None.

## Impact

- Backend auth/session login flow and session invalidation logic.
- Backend tests covering session creation, eviction order, and unauthorized follow-up requests.
- Frontend auth error handling and any user-visible messaging for login failures.
- End-to-end verification via existing `make check` and coverage targets.
