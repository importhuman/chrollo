from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import Response

from backend.app import config
from backend.app.middleware.auth import SESSION_COOKIE_NAME


def _future_iso(seconds: int) -> str:
    return (datetime.now(timezone.utc) + timedelta(seconds=seconds)).isoformat()


def _token_expired(timestamp: str) -> bool:
    if timestamp.endswith("Z"):
        timestamp = timestamp[:-1]
    return datetime.fromisoformat(timestamp) < datetime.now(timezone.utc)


def _set_session_cookie(response: Response, token: str) -> None:
    max_age = config.get_session_ttl_seconds()
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=config.get_secure_cookies(),
        max_age=max_age,
        expires=max_age,
        path="/",
    )
