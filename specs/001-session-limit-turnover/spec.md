# Feature Specification: Session Limit Turnover

**Feature Branch**: `001-session-limit-turnover`  
**Created**: 2026-04-28  
**Status**: Draft  
**Input**: User description: "Fix session-limit handling in auth-enabled mode by automatically evicting the oldest active session on a fifth login, preventing internal identifier leakage, and keeping the active-session cap at four."

## Clarifications

### Session 2026-04-28

- Q: How should two near-simultaneous logins be handled when both would exceed the active-session cap? → A: Both logins may succeed, but the system must evict the oldest sessions as needed so only the four newest active sessions remain active.
- Q: How should login treat stored sessions that are already expired at evaluation time? → A: Ignore expired sessions for cap enforcement and create the new session without evicting another non-expired session.
- Q: How should an evicted session’s next protected request be handled? → A: Use the same generic unauthenticated response or redirect behavior as any other invalid session, with no eviction-specific message.
- Q: How should the system handle ties when multiple oldest sessions share the same creation timestamp? → A: Evict any one of the tied oldest sessions.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Successful login under the session cap (Priority: P1)

As a returning authenticated user, I want login to succeed normally when I have fewer than
four active sessions so that ordinary sign-in behavior stays unchanged.

**Why this priority**: This preserves the baseline login journey and proves the feature does
not regress the common path while auth mode is enabled.

**Independent Test**: Enable auth, create a user with fewer than four active sessions, log in,
and confirm the new session is created without affecting existing active sessions.

**Acceptance Scenarios**:

1. **Given** auth mode is enabled and the user has zero active sessions, **When** the user logs
   in with valid credentials, **Then** login succeeds and one active session exists.
2. **Given** auth mode is enabled and the user has three active sessions, **When** the user logs
   in with valid credentials, **Then** login succeeds, a fourth active session is created, and no
   existing session is invalidated.
3. **Given** auth mode is enabled and one stored session is already expired,
   **When** the user logs in with valid credentials, **Then** the system ignores that expired
   session for cap enforcement and creates the new active session without evicting another
   non-expired session.

**UX Consistency Notes**: The login form, success behavior, and error presentation must remain
consistent with the existing auth flow. No new copy should appear for users who are still under
or at the cap after a successful login.

**Performance Notes**: Login under the cap must remain a non-regression path relative to the
current authenticated login flow.

---

### User Story 2 - Successful login at the session cap through oldest-session eviction (Priority: P1)

As a user who already has four active sessions, I want a new login to succeed automatically by
replacing my oldest active session so that I am never blocked from signing in on a new device or
browser.

**Why this priority**: This is the core business behavior change requested by the task.

**Independent Test**: Enable auth, create exactly four active sessions for one user, perform a
fifth login, and confirm login succeeds, the oldest active session is invalidated, and the total
number of active sessions remains four.

**Acceptance Scenarios**:

1. **Given** auth mode is enabled and the user has exactly four active sessions ordered by
   creation time, **When** the user logs in with valid credentials, **Then** login succeeds, the
   earliest created active session is invalidated, and the new session becomes active.
2. **Given** auth mode is enabled and the user has exactly four active sessions, **When** the
   user logs in repeatedly on new clients, **Then** each successful new login keeps the active
   session total at four by invalidating the oldest remaining active session.
3. **Given** auth mode is enabled and two near-simultaneous logins would both exceed the active
   session cap, **When** both logins are processed successfully, **Then** the system keeps only
   the four newest active sessions and invalidates older sessions as needed.

**UX Consistency Notes**: The user should experience a normal successful login with no special
warning modal or raw backend message. Any user-facing message must avoid internal identifiers and
must match existing auth copy tone.

**Performance Notes**: The turnover logic must keep login responsive and bounded by the same
expected user-perceived responsiveness as the current auth flow.

---

### User Story 3 - Evicted sessions are treated as logged out (Priority: P2)

As a user whose oldest session was replaced, I want that old client to be treated as signed out
on its next request so that session state stays correct and secure.

**Why this priority**: This completes the turnover flow and ensures the cap is enforced in a
user-visible and secure way after eviction occurs.

**Independent Test**: After a fifth login evicts the oldest active session, use the evicted
client to make another authenticated request and confirm it is treated as unauthenticated and must
log in again.

**Acceptance Scenarios**:

1. **Given** a session was invalidated because a newer login replaced it, **When** that old
   client makes another authenticated request, **Then** the system treats it as unauthenticated.
2. **Given** an evicted client is treated as unauthenticated, **When** the user interacts with
   protected UI again, **Then** the client is required to log in again using the existing auth
   flow.
3. **Given** an evicted session makes its next protected request, **When** the system rejects
   that request, **Then** the client receives the same generic unauthenticated response or redirect
   behavior used for any other invalid session and no eviction-specific message.

**UX Consistency Notes**: Session expiry handling must reuse existing unauthenticated handling,
including redirect, state reset, and messaging patterns, without exposing internals or showing an
eviction-specific message.

**Performance Notes**: Detecting an evicted session on a later request must remain a bounded
non-regression path for protected requests.

### Edge Cases

- If one stored session is already expired when a new login is processed, the system ignores that
  expired session for cap enforcement and creates the new session without evicting another
  non-expired session.
- If two near-simultaneous login attempts for the same user would exceed the active-session cap,
  both logins may succeed, but the system must evict the oldest sessions as needed so only the
  four newest active sessions remain active.
- If multiple oldest non-expired sessions share the same creation timestamp, the system may evict
  any one of those tied oldest sessions.
- How are unauthenticated responses, redirects, and retry paths presented after an evicted session
  makes another request?
- What happens if the login request fails for a reason unrelated to session count, such as invalid
  credentials?

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: When auth mode is enabled and a user has fewer than four active sessions, the
  system MUST allow login without invalidating any active session.
- **FR-001a**: Sessions that are already expired at login evaluation time MUST NOT count toward
  the four-session cap.
- **FR-002**: When auth mode is enabled and a user already has four active sessions, the system
  MUST allow a new login by invalidating the oldest existing active session.
- **FR-003**: The system MUST determine the oldest session using the earliest creation time among
  active sessions for that user.
- **FR-003a**: If multiple non-expired oldest sessions share the same creation timestamp, the
  system MAY evict any one of those tied oldest sessions.
- **FR-004**: After a successful login that triggered turnover, the total number of active
  sessions for that user MUST remain four.
- **FR-004a**: If multiple near-simultaneous successful logins would exceed the active-session
  cap, the system MUST resolve them by keeping only the four newest active sessions for that user.
- **FR-005**: A session invalidated by turnover MUST no longer authorize subsequent protected
  requests and the client using it MUST be required to log in again.
- **FR-006**: Client-visible login responses, errors, and follow-up unauthenticated responses MUST
  not expose user IDs, raw internal identifiers, or eviction-specific internal state.
- **FR-007**: The implementation MUST make the minimum necessary frontend and backend changes,
  follow existing patterns, and avoid database schema changes or new packages.
- **FR-008**: The system MUST preserve existing login behavior for users who are below the active
  session cap.

### Quality Requirements

- **QR-001**: The implementation MUST follow existing project abstractions and avoid new layers
  unless the plan justifies them.
- **QR-002**: Automated coverage MUST include login with fewer than four active sessions, login
  with exactly four active sessions, eviction of the oldest session, and absence of user-ID
  leakage in client-visible responses or errors.
- **QR-003**: The implementation MUST define and validate the user-visible behavior for normal
  login success, post-eviction login success, and later unauthenticated handling on the evicted
  client using the same generic unauthenticated flow as any other invalid session.
- **QR-004**: Verification MUST include `make check`, the existing coverage target set, and the
  existing Makefile target that refreshes the coverage baseline only after confirming coverage is
  unchanged or improved with no regression.

### Key Entities *(include if feature involves data)*

- **User Session**: An authenticated session belonging to one user, with active/inactive state,
  creation time, and credentials needed to authorize later requests.
- **Login Attempt**: A sign-in request evaluated against valid credentials and the user’s current
  active-session count.
- **Protected Request**: A later request that depends on a currently active session to access
  authenticated functionality.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A user with fewer than four active sessions can log in successfully without any of
  their existing active sessions being invalidated.
- **SC-001a**: If a stored session is already expired at login time, the new login succeeds
  without evicting another non-expired active session.
- **SC-002**: A user with exactly four active sessions can complete a new login successfully, and
  the number of active sessions remains four immediately after login.
- **SC-003**: In turnover scenarios, the invalidated session is always the earliest created active
  session for that user, including cases where multiple near-simultaneous successful logins require
  more than one older session to be evicted.
- **SC-003a**: If multiple non-expired oldest sessions share the same creation timestamp, eviction
  still targets one of those tied oldest sessions and never a newer session.
- **SC-004**: An evicted client is denied access on its next protected request and is required to
  log in again using the existing generic unauthenticated flow with no eviction-specific message.
- **SC-005**: Automated tests and manual verification show no client-visible user ID or raw
  internal identifier leakage in login and eviction-related responses.

## Assumptions

- Auth mode is already supported and this feature only changes behavior when `AUTH_MODE=enabled`.
- Existing session storage already tracks enough information to identify active sessions and their
  creation order without schema changes.
- Existing unauthenticated handling is the desired user experience for evicted sessions making
  later requests.
- Existing coverage commands and the baseline refresh Makefile target remain the required
  verification path for this repository, and the baseline is only refreshed after coverage is
  confirmed unchanged or improved.
