# Quickstart: Session Limit Turnover

## Preconditions

1. Configure auth-enabled mode in `.env`:
   - `AUTH_MODE=enabled`
   - `PASSWORD_PEPPER=<value>`
   - set `AUTH_VERIFICATION_REQUIRED` according to your local setup
2. Install dependencies:

```bash
make install
```

3. Initialize a fresh local database if needed:

```bash
make db-init
```

## Manual verification flow

Use these credentials unless your local fixture setup already requires different values:

- email: `abc@xyz.com`
- password: `12345678`

### 1. Create and verify the account if needed

- Sign up through the auth UI or API.
- If verification is enabled, complete the existing verification flow before continuing.

### 2. Verify normal login under the cap

- Log in on one browser/client.
- Repeat on up to four distinct browser contexts or cookie jars.
- Confirm each login succeeds normally.
- Confirm no client-visible response includes a raw user ID or internal identifier.

### 3. Verify automatic turnover at the cap

- With four non-expired sessions already active, log in from a fifth client.
- Confirm the login succeeds immediately without a separate revoke step or any client-visible
  `max_sessions`/`revoke_token` response.
- Confirm the user still has only four non-expired sessions after the login completes.

Optional DB check:

```bash
sqlite3 data/library.db "SELECT session_token, created_at, expires_at FROM sessions ORDER BY created_at ASC;"
```

### 4. Verify oldest-session eviction

- Identify the oldest client used above.
- After the fifth login succeeds, use that oldest client to call a protected page or `/api/auth/me`.
- Confirm the request is treated as unauthenticated and the user is required to log in again.
- Confirm the response path is the same generic unauthenticated behavior already used for invalid
  sessions; no eviction-specific message is shown.

### 5. Verify expired-session exclusion

- Create a scenario where one stored session is expired and three others are still valid.
- Log in again.
- Confirm the new login succeeds without evicting a non-expired session.

### 6. Run automated verification

```bash
make check
```

```bash
make coverage
```

```bash
# Run only after confirming coverage is unchanged or improved versus the committed baseline
make coverage-baseline
```
