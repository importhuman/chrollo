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


def test_create_session_turns_over_oldest_active_session_at_limit(tmp_path):
    db_path = _prepare_db(tmp_path)
    with database.connect(db_path) as conn:
        user_id = create_user(
            conn,
            email="limit@example.com",
            password_hash="hash",
            password_salt="salt",
        )

        seeded_tokens: list[str] = []
        for idx in range(4):
            token = f"token-{idx}"
            create_session(
                conn,
                user_id=user_id,
                token=token,
                expires_at=_future_iso(),
            )
            seeded_tokens.append(token)

        replacement = create_session(
            conn,
            user_id=user_id,
            token="token-4",
            expires_at=_future_iso(),
        )

        active_sessions = list_active_sessions(conn, user_id)
        active_tokens = [session.token for session in active_sessions]
        persisted_tokens = {
            row[0]
            for row in conn.execute(
                "SELECT session_token FROM sessions WHERE user_id = ? ORDER BY created_at ASC",
                (user_id,),
            ).fetchall()
        }

        assert replacement.token == "token-4"
        assert len(active_sessions) == 4
        assert seeded_tokens[0] not in active_tokens
        assert seeded_tokens[0] not in persisted_tokens
        assert active_tokens == seeded_tokens[1:] + ["token-4"]
        assert persisted_tokens == set(seeded_tokens[1:] + ["token-4"])


def test_create_session_ignores_expired_rows_when_turning_over_active_sessions(tmp_path):
    db_path = _prepare_db(tmp_path)
    with database.connect(db_path) as conn:
        user_id = create_user(
            conn,
            email="expired@example.com",
            password_hash="hash",
            password_salt="salt",
        )

        create_session(
            conn,
            user_id=user_id,
            token="expired-token",
            expires_at=_future_iso(-60),
        )
        active_tokens: list[str] = []
        for idx in range(4):
            token = f"active-{idx}"
            create_session(
                conn,
                user_id=user_id,
                token=token,
                expires_at=_future_iso(),
            )
            active_tokens.append(token)

        create_session(
            conn,
            user_id=user_id,
            token="replacement-token",
            expires_at=_future_iso(),
        )

        active_sessions = list_active_sessions(conn, user_id)
        visible_active_tokens = [session.token for session in active_sessions]
        persisted_tokens = {
            row[0]
            for row in conn.execute(
                "SELECT session_token FROM sessions WHERE user_id = ? ORDER BY created_at ASC",
                (user_id,),
            ).fetchall()
        }

        assert len(active_sessions) == 4
        assert "expired-token" in persisted_tokens
        assert active_tokens[0] not in visible_active_tokens
        assert active_tokens[0] not in persisted_tokens
        assert visible_active_tokens == active_tokens[1:] + ["replacement-token"]
        assert persisted_tokens == {"expired-token", *active_tokens[1:], "replacement-token"}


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
