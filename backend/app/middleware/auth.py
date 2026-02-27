from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from threading import Lock

from fastapi import HTTPException, Request, Response

from backend.app import config
from backend.app.database import connect, update_session_expiry
from backend.app.services import users

SESSION_COOKIE_NAME = "chrollo_session"
_SESSION_EXTENSION_THRESHOLD = timedelta(hours=1)
_SESSION_CACHE: dict[str, dict[str, object]] = {}
_CACHE_LOCK = Lock()


@dataclass(frozen=True)
class AuthenticatedUser:
    user_id: int
    email: str
    token: str
    expires_at: str


def _should_secure_cookies() -> bool:
    return config.get_secure_cookies()


def _cookie_kwargs(max_age: int) -> dict[str, object]:
    return {
        "httponly": True,
        "samesite": "lax",
        "secure": _should_secure_cookies(),
        "max_age": max_age,
        "expires": max_age,
        "path": "/",
    }


def _cache_session(token: str, user_id: int, email: str, expires_at: str) -> None:
    with _CACHE_LOCK:
        _SESSION_CACHE[token] = {
            "user_id": user_id,
            "email": email,
            "expires_at": expires_at,
        }


def _prune_cache(token: str) -> None:
    with _CACHE_LOCK:
        _SESSION_CACHE.pop(token, None)


def require_user(request: Request, response: Response) -> AuthenticatedUser:
    token = request.cookies.get(SESSION_COOKIE_NAME)
    if not token:
        raise HTTPException(status_code=401, detail="Authentication required")

    now = datetime.now(timezone.utc)

    cached = _SESSION_CACHE.get(token)
    if cached:
        expires_at = users.parse_iso(cached["expires_at"])
        if expires_at >= now:
            db_path = config.get_db_path()
            with connect(db_path) as conn:
                session = users.get_session_by_token(conn, token)
                if session is None:
                    _prune_cache(token)
                    raise HTTPException(status_code=401, detail="Invalid session")
                expires_at_dt = users.parse_iso(session.expires_at)
                if expires_at_dt < now:
                    users.delete_session(conn, token)
                    _prune_cache(token)
                    raise HTTPException(status_code=401, detail="Session expired")

            _set_cookie(response, token)
            return AuthenticatedUser(
                user_id=int(cached["user_id"]),
                email=str(cached["email"]),
                token=token,
                expires_at=cached["expires_at"],
            )
        _prune_cache(token)

    db_path = config.get_db_path()
    with connect(db_path) as conn:
        session = users.get_session_by_token(conn, token)
        if session is None:
            raise HTTPException(status_code=401, detail="Invalid session")
        expires_at_dt = users.parse_iso(session.expires_at)
        if expires_at_dt < now:
            users.delete_session(conn, token)
            raise HTTPException(status_code=401, detail="Session expired")

        ttl_seconds = config.get_session_ttl_seconds()
        needs_extension = expires_at_dt - now <= _SESSION_EXTENSION_THRESHOLD
        if needs_extension:
            new_expires = (now + timedelta(seconds=ttl_seconds)).isoformat()
            update_session_expiry(conn, token, new_expires)
            expires_at_value = new_expires
        else:
            expires_at_value = session.expires_at

        user_row = users.get_user_by_id(conn, session.user_id)
        if user_row is None:
            users.delete_session(conn, token)
            raise HTTPException(status_code=401, detail="Unknown user")

    _cache_session(token, session.user_id, user_row["email"], expires_at_value)
    _set_cookie(response, token)

    return AuthenticatedUser(
        user_id=session.user_id,
        email=user_row["email"],
        token=token,
        expires_at=expires_at_value,
    )


def _set_cookie(response: Response, token: str) -> None:
    max_age = config.get_session_ttl_seconds()
    # Response.set_cookie handles overriding existing cookie
    response.set_cookie(SESSION_COOKIE_NAME, token, **_cookie_kwargs(max_age))
