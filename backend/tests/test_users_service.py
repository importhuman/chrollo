import sqlite3
from contextlib import closing
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from backend.app import database
from backend.app.services import users as users_service
from backend.app.services.users import (
    Session,
    SessionLimitError,
    create_email_verification_token,
    create_password_reset_token,
    create_session,
    create_user,
    delete_email_verification_token,
    delete_password_reset_token,
    get_email_verification_token,
    get_password_reset_token,
    get_session_by_token,
    get_user_by_email,
    list_active_sessions,
    normalize_email,
)


def _schema_sql() -> str:
    return Path("backend/sql/schema.sql").read_text(encoding="utf-8")


def _prepare_db(tmp_path) -> str:
    db_path = tmp_path / "library.db"
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(_schema_sql())
    return str(db_path)


def _future_iso(seconds: int = 60 * 60) -> str:
    return (datetime.now(timezone.utc) + timedelta(seconds=seconds)).isoformat()


def test_normalize_email_strips_plus_and_lowercases():
    assert normalize_email("User+alias@Example.COM") == "user@example.com"


def test_create_user_and_session(tmp_path):
    db_path = _prepare_db(tmp_path)
    with database.connect(db_path) as conn:
        user_id = create_user(
            conn,
            email="Test+Alias@EXAMPLE.com",
            password_hash="hash",
            password_salt="salt",
        )
        session = create_session(
            conn,
            user_id=user_id,
            token="session-token",
            expires_at=_future_iso(),
        )

        assert isinstance(session, Session)
        assert session.user_id == user_id
        fetched = get_session_by_token(conn, "session-token")
        assert fetched is not None
        assert fetched.token == "session-token"
        assert get_user_by_email(conn, "test@example.com")["id"] == user_id


def test_session_limit_prevents_more_than_four(tmp_path):
    db_path = _prepare_db(tmp_path)
    with database.connect(db_path) as conn:
        user_id = create_user(
            conn,
            email="limit@example.com",
            password_hash="hash",
            password_salt="salt",
        )

        for idx in range(4):
            create_session(
                conn,
                user_id=user_id,
                token=f"token-{idx}",
                expires_at=_future_iso(),
            )

        with pytest.raises(SessionLimitError, match="Maximum active sessions reached"):
            create_session(
                conn,
                user_id=user_id,
                token="token-4",
                expires_at=_future_iso(),
            )

        assert len(list_active_sessions(conn, user_id)) == 4


def test_create_session_can_evict_oldest_active_session(tmp_path, monkeypatch):
    db_path = _prepare_db(tmp_path)
    created_times = iter(datetime(2026, 1, 1, tzinfo=timezone.utc) + timedelta(seconds=offset) for offset in range(16))
    monkeypatch.setattr(users_service, "_now", lambda: next(created_times))

    with database.connect(db_path) as conn:
        user_id = create_user(
            conn,
            email="evict@example.com",
            password_hash="hash",
            password_salt="salt",
        )

        for idx in range(4):
            create_session(
                conn,
                user_id=user_id,
                token=f"token-{idx}",
                expires_at=_future_iso(),
            )

        created = create_session(
            conn,
            user_id=user_id,
            token="token-4",
            expires_at=_future_iso(),
            evict_oldest=True,
        )

        active_tokens = [session.token for session in list_active_sessions(conn, user_id)]

        assert created.token == "token-4"
        assert get_session_by_token(conn, "token-0") is None
        assert active_tokens == ["token-1", "token-2", "token-3", "token-4"]


def test_token_lifecycle(tmp_path):
    db_path = _prepare_db(tmp_path)
    with database.connect(db_path) as conn:
        user_id = create_user(
            conn,
            email="token@example.com",
            password_hash="hash",
            password_salt="salt",
        )

        verification_hash = "verify"
        expires = _future_iso()
        create_email_verification_token(conn, user_id=user_id, token_hash=verification_hash, expires_at=expires)
        token_record = get_email_verification_token(conn, verification_hash)
        assert token_record is not None
        assert token_record.user_id == user_id
        delete_email_verification_token(conn, verification_hash)
        assert get_email_verification_token(conn, verification_hash) is None

        reset_hash = "reset"
        create_password_reset_token(conn, user_id=user_id, token_hash=reset_hash, expires_at=expires)
        reset_record = get_password_reset_token(conn, reset_hash)
        assert reset_record is not None
        assert reset_record.user_id == user_id
        delete_password_reset_token(conn, reset_hash)
        assert get_password_reset_token(conn, reset_hash) is None
