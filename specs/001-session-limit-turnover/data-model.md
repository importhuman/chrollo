# Data Model: Session Limit Turnover

## User

- **Source**: `users` table
- **Fields used by this feature**:
  - `id`: unique user identifier
  - `email`: normalized login identity
  - `is_verified`: gate for login outcome when verification is required
- **Relationships**:
  - One user has many sessions.
- **Feature rules**:
  - Session turnover applies only after credentials are valid and the user is allowed to log in.

## User Session

- **Source**: `sessions` table and `backend.app.services.users.Session`
- **Fields used by this feature**:
  - `user_id`: owning user
  - `session_token`: unique cookie-backed session token
  - `expires_at`: expiry timestamp used to decide whether the session counts toward the cap
  - `created_at`: creation timestamp used to identify the oldest non-expired session
- **Relationships**:
  - Many sessions belong to one user.
- **Validation / invariants**:
  - At most 4 non-expired sessions may remain active for a user after any successful login.
  - Expired sessions do not count toward the cap.
  - If turnover is needed, eviction targets the oldest non-expired session.
  - If multiple oldest non-expired sessions share the same `created_at`, any one of those tied
    oldest sessions may be evicted.
- **Lifecycle states**:
  - `active`: stored session whose `expires_at` is still in the future
  - `expired`: stored session whose `expires_at` is in the past; ignored for cap enforcement and
    removed lazily by existing auth checks when encountered
  - `evicted`: formerly active session removed from the table during turnover
- **State transitions**:
  - `create login` → `active`
  - `time passes beyond expires_at` → `expired`
  - `new login at cap` → oldest `active` becomes `evicted`
  - `evicted or expired request reuse` → protected request becomes unauthenticated

## Login Attempt

- **Source**: `POST /api/auth/login`
- **Fields used by this feature**:
  - `email`
  - `password`
- **Outcome states relevant to this feature**:
  - `invalid_credentials`: credentials fail verification
  - `check_email`: user is not verified when verification is required
  - `authenticated`: login succeeds, either under the cap or after automatic turnover
- **Feature rules**:
  - A successful login may create a new session directly or create one after evicting the oldest
    non-expired session.
  - The client must never receive a raw user ID or internal identifier during session-cap handling.

## Protected Request

- **Source**: Any authenticated API request using `chrollo_session`
- **Fields used by this feature**:
  - `session_token` from cookie
- **Outcome states relevant to this feature**:
  - `authorized`: token resolves to a non-expired stored session
  - `unauthenticated`: token is missing, evicted, expired, or otherwise invalid
- **Feature rules**:
  - A request from an evicted session must follow the same generic unauthenticated path as any
    other invalid session.
