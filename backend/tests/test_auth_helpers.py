from datetime import datetime, timedelta, timezone

from fastapi import Response

from backend.app.services import auth_helpers


def test_future_iso_and_token_expiry_helpers():
    future_timestamp = auth_helpers._future_iso(60)
    assert auth_helpers._token_expired(future_timestamp) is False

    expired_timestamp = (datetime.now(timezone.utc) - timedelta(seconds=60)).isoformat()
    assert auth_helpers._token_expired(expired_timestamp) is True


def test_set_session_cookie_uses_configured_cookie_settings(monkeypatch):
    monkeypatch.setattr(auth_helpers.config, "get_session_ttl_seconds", lambda: 123)
    monkeypatch.setattr(auth_helpers.config, "get_secure_cookies", lambda: True)
    response = Response()

    auth_helpers._set_session_cookie(response, "session-token")

    cookie_header = response.headers["set-cookie"]
    assert "chrollo_session=session-token" in cookie_header
    assert "HttpOnly" in cookie_header
    assert "Max-Age=123" in cookie_header
    assert "Path=/" in cookie_header
    assert "SameSite=lax" in cookie_header
    assert "Secure" in cookie_header


def test_revoke_token_store_and_consume_paths():
    auth_helpers._REVOKE_TOKENS.clear()

    token = auth_helpers._store_revoke_token(42)
    assert auth_helpers._consume_revoke_token(token) == 42
    assert auth_helpers._consume_revoke_token(token) is None

    auth_helpers._REVOKE_TOKENS["expired"] = (42, datetime.now(timezone.utc) - timedelta(seconds=1))
    assert auth_helpers._consume_revoke_token("expired") is None
    assert auth_helpers._consume_revoke_token("missing") is None
