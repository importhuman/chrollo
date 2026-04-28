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


def _seed_sessions(conn, *, user_id: int, sessions: list[dict[str, str]]) -> None:
    """Insert deterministic session rows so ordering and expiry rules can be tested directly."""
    conn.executemany(
        "INSERT INTO sessions (user_id, session_token, expires_at, created_at) VALUES (?, ?, ?, ?)",
        [
            (
                user_id,
                session["token"],
                session["expires_at"],
                session["created_at"],
            )
            for session in sessions
        ],
    )


def _session_row(token: str, *, created_at: str, expires_at: str) -> dict[str, str]:
    return {
        "token": token,
        "created_at": created_at,
        "expires_at": expires_at,
    }


def _assert_active_tokens(conn, user_id: int, expected_tokens: list[str]) -> None:
    assert [session.token for session in list_active_sessions(conn, user_id)] == expected_tokens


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


def test_create_session_ignores_expired_sessions_below_cap(tmp_path):
    db_path = _prepare_db(tmp_path)
    now = datetime.now(timezone.utc)
    with database.connect(db_path) as conn:
        user_id = create_user(
            conn,
            email="under-cap@example.com",
            password_hash="hash",
            password_salt="salt",
        )
        _seed_sessions(
            conn,
            user_id=user_id,
            sessions=[
                _session_row(
                    "expired-token",
                    created_at=(now - timedelta(hours=3)).isoformat(),
                    expires_at=(now - timedelta(minutes=5)).isoformat(),
                ),
                _session_row(
                    "active-1",
                    created_at=(now - timedelta(hours=2)).isoformat(),
                    expires_at=(now + timedelta(hours=2)).isoformat(),
                ),
                _session_row(
                    "active-2",
                    created_at=(now - timedelta(hours=1)).isoformat(),
                    expires_at=(now + timedelta(hours=3)).isoformat(),
                ),
            ],
        )

        created = create_session(
            conn,
            user_id=user_id,
            token="new-token",
            expires_at=(now + timedelta(hours=4)).isoformat(),
        )

        assert created.token == "new-token"
        assert get_session_by_token(conn, "expired-token") is not None
        _assert_active_tokens(conn, user_id, ["active-1", "active-2", "new-token"])


def test_create_session_evicts_oldest_non_expired_at_cap(tmp_path):
    db_path = _prepare_db(tmp_path)
    now = datetime.now(timezone.utc)
    with database.connect(db_path) as conn:
        user_id = create_user(
            conn,
            email="turnover@example.com",
            password_hash="hash",
            password_salt="salt",
        )
        _seed_sessions(
            conn,
            user_id=user_id,
            sessions=[
                _session_row(
                    f"active-{index}",
                    created_at=(now - timedelta(hours=4 - index)).isoformat(),
                    expires_at=(now + timedelta(hours=4)).isoformat(),
                )
                for index in range(4)
            ],
        )

        created = create_session(
            conn,
            user_id=user_id,
            token="fresh-token",
            expires_at=(now + timedelta(hours=5)).isoformat(),
        )

        assert created.token == "fresh-token"
        assert get_session_by_token(conn, "active-0") is None
        _assert_active_tokens(conn, user_id, ["active-1", "active-2", "active-3", "fresh-token"])


def test_create_session_evicts_one_tied_oldest_session(tmp_path):
    db_path = _prepare_db(tmp_path)
    now = datetime.now(timezone.utc)
    shared_created_at = (now - timedelta(hours=4)).isoformat()
    with database.connect(db_path) as conn:
        user_id = create_user(
            conn,
            email="ties@example.com",
            password_hash="hash",
            password_salt="salt",
        )
        _seed_sessions(
            conn,
            user_id=user_id,
            sessions=[
                _session_row(
                    "tied-oldest-a",
                    created_at=shared_created_at,
                    expires_at=(now + timedelta(hours=2)).isoformat(),
                ),
                _session_row(
                    "tied-oldest-b",
                    created_at=shared_created_at,
                    expires_at=(now + timedelta(hours=2)).isoformat(),
                ),
                _session_row(
                    "newer-1",
                    created_at=(now - timedelta(hours=2)).isoformat(),
                    expires_at=(now + timedelta(hours=2)).isoformat(),
                ),
                _session_row(
                    "newer-2",
                    created_at=(now - timedelta(hours=1)).isoformat(),
                    expires_at=(now + timedelta(hours=2)).isoformat(),
                ),
            ],
        )

        create_session(
            conn,
            user_id=user_id,
            token="fresh-token",
            expires_at=(now + timedelta(hours=5)).isoformat(),
        )

        active_tokens = [session.token for session in list_active_sessions(conn, user_id)]
        assert "fresh-token" in active_tokens
        assert "newer-1" in active_tokens
        assert "newer-2" in active_tokens
        assert len({"tied-oldest-a", "tied-oldest-b"}.intersection(active_tokens)) == 1
        assert len(active_tokens) == 4


def test_create_session_keeps_only_four_newest_sessions_after_repeated_logins(tmp_path):
    db_path = _prepare_db(tmp_path)
    now = datetime.now(timezone.utc)
    with database.connect(db_path) as conn:
        user_id = create_user(
            conn,
            email="repeated@example.com",
            password_hash="hash",
            password_salt="salt",
        )
        _seed_sessions(
            conn,
            user_id=user_id,
            sessions=[
                _session_row(
                    f"seed-{index}",
                    created_at=(now - timedelta(hours=4 - index)).isoformat(),
                    expires_at=(now + timedelta(hours=6)).isoformat(),
                )
                for index in range(4)
            ],
        )

        for index in range(3):
            create_session(
                conn,
                user_id=user_id,
                token=f"fresh-{index}",
                expires_at=(now + timedelta(hours=8)).isoformat(),
            )

        _assert_active_tokens(conn, user_id, ["seed-3", "fresh-0", "fresh-1", "fresh-2"])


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
