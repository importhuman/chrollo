# Research: Session Limit Turnover

## Decision 1: Move turnover into the existing backend session-creation flow

- **Decision**: Implement session turnover inside `backend.app.services.users.create_session`
  and keep `/api/auth/login` responsible for returning the normal authenticated response after
  the session is created.
- **Rationale**: The current failure path requires a client-visible `max_sessions` response plus
  a follow-up revoke call. That is the direct source of the raw user-ID leak and adds an extra
  auth round-trip. Centralizing turnover in the existing session-creation path keeps the rule in
  one place and preserves the current happy-path frontend login behavior.
- **Alternatives considered**:
  - Keep the current `max_sessions` + `/api/auth/sessions/revoke-oldest` retry flow — rejected
    because it still exposes an unnecessary branch in the login contract and caused the current
    leak.
  - Add a new session-management service or schema change — rejected because the existing
    `sessions` table and `users.py` service already carry the required data.

## Decision 2: Define the enforced cap in terms of non-expired sessions only

- **Decision**: Count only non-expired sessions toward the 4-session cap. When turnover is
  needed, choose from non-expired sessions ordered by `created_at ASC`. If multiple oldest
  sessions share the same `created_at`, any of those tied oldest sessions may be evicted.
- **Rationale**: The spec clarifies that expired sessions must not count toward the cap. The
  existing `_active_sessions` helper already filters by expiry, so the design can reuse that
  behavior without schema changes. Tie handling must remain simple because the current session
  model does not provide an additional business-level tie-breaker requirement.
- **Alternatives considered**:
  - Count all stored session rows — rejected because expired rows would incorrectly block login.
  - Add deterministic tie-break metadata — rejected because it would require extra persistence
    behavior or schema assumptions outside the requested scope.
  - Purge every expired row during login — rejected as unnecessary for correctness because cap
    enforcement only depends on the active subset.

## Decision 3: Preserve existing generic auth responses for evicted clients

- **Decision**: A login that triggers turnover still returns `status="authenticated"`. An
  evicted session’s later protected request is rejected through the existing invalid-session or
  expired-session backend path, with no eviction-specific message and no raw identifiers.
- **Rationale**: This matches the clarified UX requirement and avoids teaching the frontend a new
  auth state. The current middleware already turns missing, expired, and deleted sessions into
  generic 401 responses, so the implementation can reuse that contract.
- **Alternatives considered**:
  - Return a new `session_replaced` or `max_sessions` status — rejected because it leaks internal
    mechanics into the client contract.
  - Keep the revoke-token endpoint as part of the primary flow — rejected because the feature now
    requires automatic turnover during login.

## Decision 4: Prove the fix primarily with backend tests and full-repo verification

- **Decision**: Add targeted regression coverage in backend service/API tests, then run
  `make check` and `make coverage`, and use `make coverage-baseline` only if coverage is
  unchanged or improved versus the committed baseline.
- **Rationale**: The business rule lives in backend persistence and auth endpoints. Existing
  frontend login behavior already treats `authenticated` as success, so the high-risk regression
  surface is the backend contract and session lifecycle, not a new client interaction flow.
- **Alternatives considered**:
  - Rely on manual browser testing only — rejected because session-ordering and leakage checks are
    easier to assert precisely in automated tests.
  - Add broad frontend test scaffolding first — rejected because it does not prove the session
    eviction rule at the source of truth.
