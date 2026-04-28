# Contract: Auth Session Turnover

## POST `/api/auth/login`

### Request

```json
{
  "email": "abc@xyz.com",
  "password": "12345678"
}
```

### Success behavior

- Valid credentials with fewer than 4 non-expired sessions:
  - Response body status remains `authenticated`
  - A new `chrollo_session` cookie is set
  - No existing non-expired session is invalidated
- Valid credentials with exactly 4 non-expired sessions:
  - Response body status remains `authenticated`
  - The oldest non-expired stored session is deleted before the new session is stored
  - The active non-expired session count remains 4 after the response completes
- Valid credentials with expired stored sessions present:
  - Expired sessions do not count toward the cap
  - No non-expired session is evicted unless 4 non-expired sessions already exist

### Error behavior

- Invalid credentials continue to return the existing generic invalid-credentials response.
- Unverified users continue to return the existing `check_email` response when verification is
  required.
- Session-cap handling must not return raw user IDs, token values, or any other internal
  identifier.

### Contract change from current behavior

- The login flow no longer relies on a client-visible `max_sessions` response to complete a fifth
  login.
- Login responses no longer include a `revoke_token` field for session-cap handling.
- A successful fifth login must complete in one login request.

## Protected authenticated requests

### Evicted session behavior

- A request made later with an evicted `chrollo_session` cookie must be rejected through the same
  generic unauthenticated mechanism already used for invalid or expired sessions.
- The response must not include eviction-specific messaging or internal identifiers.

## Existing auxiliary endpoint

## POST `/api/auth/sessions/revoke-oldest`

- This endpoint exists in the current codebase.
- This feature does not require it for the primary login path.
- Login no longer issues revoke tokens as part of session-cap handling.
- No new client flow should depend on this endpoint to complete a fifth login.
