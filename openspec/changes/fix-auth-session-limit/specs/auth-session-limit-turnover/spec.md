## ADDED Requirements

### Requirement: Login turnover preserves the active session cap
The system SHALL allow an authenticated user to log in when they already have 4 active sessions by invalidating the oldest active session before issuing the new session. After the login completes, the user MUST have no more than 4 active sessions.

#### Scenario: Login below the active-session limit
- **WHEN** a user with fewer than 4 active sessions logs in with valid credentials
- **THEN** the system creates a new active session and does not invalidate any existing active session

#### Scenario: Login at the active-session limit
- **WHEN** a user with exactly 4 active sessions logs in with valid credentials
- **THEN** the system invalidates the oldest active session and creates a new active session
- **THEN** the user has exactly 4 active sessions after the login succeeds

### Requirement: Evicted sessions become unauthenticated
The system SHALL treat an automatically invalidated session as no longer authenticated on all subsequent requests.

#### Scenario: Request from an evicted session
- **WHEN** a session that was evicted during a later successful login makes another authenticated request
- **THEN** the system rejects the request as unauthenticated and requires the user to log in again

### Requirement: Session-limit handling does not leak internal identifiers
The system SHALL NOT expose raw internal identifiers such as user IDs in any client-visible response or error produced during session-limit handling.

#### Scenario: Successful turnover at the limit
- **WHEN** a user logs in while already at the active-session limit
- **THEN** the login succeeds without returning any client-visible message that includes a raw internal identifier

#### Scenario: Client-visible auth failure remains sanitized
- **WHEN** the client receives any user-visible auth error during login or follow-up handling
- **THEN** the response and displayed message omit raw internal identifiers such as numeric user IDs
