## Context

`AUTH_MODE=enabled` routes login through backend-managed sessions with a hard limit of 4 active sessions per user. The current implementation rejects a fifth login with an error that includes the internal user identifier, which is both a UX problem and an information-leak problem. The requested change is intentionally narrow: keep the existing auth/session model, avoid schema changes, and update only the minimum backend/frontend paths needed to make login turnover automatic and client-visible behavior sanitized.

## Goals / Non-Goals

**Goals:**
- Preserve the 4-session cap for authenticated users.
- Allow a new login to succeed by evicting the oldest active session first.
- Ensure evicted sessions fail subsequent authenticated requests as unauthenticated.
- Remove internal identifiers from any client-visible error or response path tied to session-limit handling.
- Cover the behavior with backend and frontend regression tests using existing tooling.

**Non-Goals:**
- Changing the session cap value or making it configurable.
- Introducing new persistence structures, schema changes, or packages.
- Reworking the overall authentication UX beyond any minimal messaging changes required by the sanitized behavior.

## Decisions

### Perform session turnover inside the backend login flow
The backend login path should own the session-limit decision because it already controls session creation and session validity. When the user already has 4 active sessions, the login flow will identify the oldest active session by creation time, invalidate it, and then create the new session in the same flow.

**Rationale:** This keeps session-cap enforcement authoritative on the server, avoids frontend workarounds, and directly satisfies the requirement that a later request from the evicted session becomes unauthenticated.

**Alternative considered:** Keep the current rejection behavior and ask the client to manage sessions. Rejected because it preserves the bad UX and spreads session-management logic into the frontend.

### Use existing session invalidation mechanics rather than introducing new state
The turnover should reuse whatever mechanism currently marks a session inactive or deletes it from active use, so follow-up requests naturally fail existing authentication checks.

**Rationale:** Reusing established invalidation behavior minimizes code churn and keeps request-time auth semantics unchanged.

**Alternative considered:** Add an explicit "evicted" state. Rejected because it implies wider model changes without clear product value.

### Sanitize client-visible failures at the API boundary
If login still fails for unrelated reasons, the backend response must avoid exposing user IDs or other raw internal identifiers. Frontend handling should rely on generic user-safe messaging from the API rather than formatting backend internals.

**Rationale:** The leak originates from a user-visible path, so the API contract must be safe by default.

**Alternative considered:** Strip identifiers only in the frontend. Rejected because it leaves other clients and logs-to-response paths vulnerable.

## Risks / Trade-offs

- [Concurrent logins around the session cap could race] → Mitigation: keep turnover and new-session creation tightly sequenced in the existing login transaction/connection pattern where possible, and cover the deterministic oldest-session path in tests.
- [Oldest-session ordering may depend on timestamp precision or query ordering] → Mitigation: use explicit ordering by session creation timestamp, with a deterministic tie-breaker if the existing query layer supports one.
- [Frontend tests may not currently assert sanitized auth errors] → Mitigation: add a focused regression test for the visible response/message rather than broad UI rewrites.

## Migration Plan

- No schema or data migration required.
- Deploy backend and frontend changes together; backend-first remains safe because sanitized login behavior is backwards-compatible for the client.
- Rollback path: revert the login-flow change to restore the prior rejection behavior if unexpected auth regressions appear.

## Open Questions

- None at proposal time; implementation should confirm the existing session invalidation primitive and use it directly.
