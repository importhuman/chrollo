import sqlite3
from contextlib import closing
from datetime import datetime, timedelta, timezone
from pathlib import Path

from backend.app import database
from backend.app.services.users import (
    Session,
    create_email_verification_token,
    create_password_reset_token,
    create_session,
    create_user,
    delete_email_verification_token,
    delete_email_verification_tokens_for_user,
    delete_password_reset_token,
    delete_password_reset_tokens_for_user,
    get_active_email_verification_token,
    get_active_password_reset_token,
    get_email_verification_token,
    get_or_create_local_user,
    get_password_reset_token,
    get_session_by_token,
    get_user_by_email,
    list_active_sessions,
    normalize_email,
    revoke_oldest_session,
    update_user_password,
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


def test_session_limit_evicts_oldest_active_session(tmp_path):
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

        create_session(
            conn,
            user_id=user_id,
            token="token-4",
            expires_at=_future_iso(),
        )

        active_tokens = {session.token for session in list_active_sessions(conn, user_id)}
        assert len(active_tokens) == 4
        assert "token-0" not in active_tokens
        assert active_tokens == {"token-1", "token-2", "token-3", "token-4"}


def test_get_or_create_local_user_is_idempotent(tmp_path):
    db_path = _prepare_db(tmp_path)
    with database.connect(db_path) as conn:
        first_user_id = get_or_create_local_user(conn)
        second_user_id = get_or_create_local_user(conn)

        assert first_user_id == second_user_id
        local_user = get_user_by_email(conn, "local@chrollo.app")
        assert local_user is not None
        assert local_user["is_verified"] == 1


def test_revoke_oldest_session_only_removes_active_sessions(tmp_path):
    db_path = _prepare_db(tmp_path)
    with database.connect(db_path) as conn:
        user_id = create_user(
            conn,
            email="revoke@example.com",
            password_hash="hash",
            password_salt="salt",
        )
        create_session(
            conn,
            user_id=user_id,
            token="active-oldest",
            expires_at=_future_iso(),
        )
        create_session(
            conn,
            user_id=user_id,
            token="active-newer",
            expires_at=_future_iso(),
        )
        conn.execute(
            "INSERT INTO sessions (user_id, session_token, expires_at, created_at) VALUES (?, ?, ?, ?)",
            (user_id, "expired-oldest", _future_iso(-60), "2000-01-01T00:00:00+00:00"),
        )

        assert revoke_oldest_session(conn, user_id) is True
        assert get_session_by_token(conn, "active-oldest") is None
        assert get_session_by_token(conn, "active-newer") is not None
        assert get_session_by_token(conn, "expired-oldest") is not None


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
        active_verification_token = get_active_email_verification_token(conn, user_id)
        assert active_verification_token is not None
        assert active_verification_token.token_hash == verification_hash
        delete_email_verification_token(conn, verification_hash)
        assert get_email_verification_token(conn, verification_hash) is None

        second_verification_hash = "verify-2"
        create_email_verification_token(conn, user_id=user_id, token_hash=second_verification_hash, expires_at=expires)
        delete_email_verification_tokens_for_user(conn, user_id)
        assert get_email_verification_token(conn, second_verification_hash) is None

        reset_hash = "reset"
        create_password_reset_token(conn, user_id=user_id, token_hash=reset_hash, expires_at=expires)
        reset_record = get_password_reset_token(conn, reset_hash)
        assert reset_record is not None
        assert reset_record.user_id == user_id
        active_reset_token = get_active_password_reset_token(conn, user_id)
        assert active_reset_token is not None
        assert active_reset_token.token_hash == reset_hash
        delete_password_reset_token(conn, reset_hash)
        assert get_password_reset_token(conn, reset_hash) is None

        second_reset_hash = "reset-2"
        create_password_reset_token(conn, user_id=user_id, token_hash=second_reset_hash, expires_at=expires)
        delete_password_reset_tokens_for_user(conn, user_id)
        assert get_password_reset_token(conn, second_reset_hash) is None

        update_user_password(conn, user_id, "next-hash", "next-salt")
        updated_user = get_user_by_email(conn, "token@example.com")
        assert updated_user["password_hash"] == "next-hash"
        assert updated_user["password_salt"] == "next-salt"
