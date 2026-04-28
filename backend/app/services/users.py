from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Iterable, Optional

_SESSION_LIMIT = 4
_LOCAL_USER_EMAIL = "local@chrollo.app"
_LOCAL_USER_PASSWORD_HASH = "local-password-hash"
_LOCAL_USER_PASSWORD_SALT = "local-password-salt"


@contextmanager
def _row_factory(conn: sqlite3.Connection):
    previous = conn.row_factory
    conn.row_factory = sqlite3.Row
    try:
        yield
    finally:
        conn.row_factory = previous


def _now() -> datetime:
    return datetime.now(timezone.utc)


def parse_iso(value: str) -> datetime:
    if value.endswith("Z"):
        value = value[:-1]
    return datetime.fromisoformat(value)


def _fetch_rows(conn: sqlite3.Connection, query: str, params: Iterable[object]) -> list[sqlite3.Row]:
    with _row_factory(conn):
        cursor = conn.execute(query, tuple(params))
        return cursor.fetchall()


def _fetch_row(conn: sqlite3.Connection, query: str, params: Iterable[object]) -> Optional[sqlite3.Row]:
    with _row_factory(conn):
        cursor = conn.execute(query, tuple(params))
        return cursor.fetchone()


def normalize_email(email: str) -> str:
    stripped = email.strip()
    local, _, domain = stripped.partition("@")
    if not domain:
        return stripped.lower()
    local = local.split("+", 1)[0]
    return f"{local.lower()}@{domain.lower()}"


@dataclass(frozen=True)
class Session:
    user_id: int
    token: str
    expires_at: str
    created_at: str


@dataclass(frozen=True)
class TokenRecord:
    user_id: int
    token_hash: str
    expires_at: str


def create_user(
    conn: sqlite3.Connection,
    *,
    email: str,
    password_hash: str,
    password_salt: str,
) -> int:
    normalized = normalize_email(email)
    cursor = conn.execute(
        "INSERT INTO users (email, password_hash, password_salt) VALUES (?, ?, ?)",
        (normalized, password_hash, password_salt),
    )
    return cursor.lastrowid


def get_or_create_local_user(conn: sqlite3.Connection) -> int:
    normalized = normalize_email(_LOCAL_USER_EMAIL)
    row = _fetch_row(conn, "SELECT id FROM users WHERE email = ?", [normalized])
    if row is not None:
        return int(row["id"])
    cursor = conn.execute(
        "INSERT INTO users (email, password_hash, password_salt, is_verified) VALUES (?, ?, ?, 1)",
        (normalized, _LOCAL_USER_PASSWORD_HASH, _LOCAL_USER_PASSWORD_SALT),
    )
    return cursor.lastrowid


def get_user_by_email(conn: sqlite3.Connection, email: str) -> Optional[sqlite3.Row]:
    normalized = normalize_email(email)
    return _fetch_row(conn, "SELECT * FROM users WHERE email = ?", [normalized])


def get_user_by_id(conn: sqlite3.Connection, user_id: int) -> Optional[sqlite3.Row]:
    return _fetch_row(conn, "SELECT * FROM users WHERE id = ?", [user_id])


def _non_expired_sessions_ordered(conn: sqlite3.Connection, user_id: int) -> list[Session]:
    rows = _fetch_rows(
        conn,
        ("SELECT user_id, session_token, expires_at, created_at FROM sessions WHERE user_id = ?"),
        [str(user_id)],
    )
    now = _now()
    sessions = []
    for row in rows:
        expires = parse_iso(row["expires_at"])
        if expires >= now:
            sessions.append(
                Session(
                    row["user_id"],
                    row["session_token"],
                    row["expires_at"],
                    row["created_at"],
                )
            )
    sessions.sort(key=lambda session: session.created_at)
    return sessions


# Backward-compatible internal alias while session-cap logic is refactored onto
# shared non-expired ordering helpers.
def _active_sessions(conn: sqlite3.Connection, user_id: int) -> list[Session]:
    return _non_expired_sessions_ordered(conn, user_id)


def _oldest_non_expired_session(conn: sqlite3.Connection, user_id: int) -> Optional[Session]:
    sessions = _non_expired_sessions_ordered(conn, user_id)
    if not sessions:
        return None
    return sessions[0]


def list_active_sessions(conn: sqlite3.Connection, user_id: int) -> list[Session]:
    return _non_expired_sessions_ordered(conn, user_id)


def create_session(conn: sqlite3.Connection, *, user_id: int, token: str, expires_at: str) -> Session:
    active = _non_expired_sessions_ordered(conn, user_id)
    if len(active) >= _SESSION_LIMIT:
        delete_session(conn, active[0].token)

    created_at = _now().isoformat()
    conn.execute(
        ("INSERT INTO sessions (user_id, session_token, expires_at, created_at) VALUES (?, ?, ?, ?)"),
        (user_id, token, expires_at, created_at),
    )
    return Session(
        user_id=user_id,
        token=token,
        expires_at=expires_at,
        created_at=created_at,
    )


def get_session_by_token(conn: sqlite3.Connection, token: str) -> Optional[Session]:
    row = _fetch_row(
        conn,
        ("SELECT user_id, session_token, expires_at, created_at FROM sessions WHERE session_token = ?"),
        [token],
    )
    if row is None:
        return None
    return Session(
        row["user_id"],
        row["session_token"],
        row["expires_at"],
        row["created_at"],
    )


def delete_session(conn: sqlite3.Connection, token: str) -> None:
    conn.execute(
        "DELETE FROM sessions WHERE session_token = ?",
        (token,),
    )


def revoke_oldest_session(conn: sqlite3.Connection, user_id: int) -> bool:
    session = _oldest_non_expired_session(conn, user_id)
    if session is None:
        return False

    delete_session(conn, session.token)
    return True


_TOKEN_TABLES = {
    "email": "email_verification_tokens",
    "reset": "password_reset_tokens",
}


def _insert_token(
    conn: sqlite3.Connection,
    table_key: str,
    *,
    user_id: int,
    token_hash: str,
    expires_at: str,
) -> None:
    table = _TOKEN_TABLES[table_key]
    conn.execute(
        f"INSERT INTO {table} (user_id, token_hash, expires_at) VALUES (?, ?, ?)",
        (user_id, token_hash, expires_at),
    )


def _get_token(conn: sqlite3.Connection, table_key: str, token_hash: str) -> Optional[TokenRecord]:
    table = _TOKEN_TABLES[table_key]
    row = _fetch_row(
        conn,
        f"SELECT user_id, token_hash, expires_at FROM {table} WHERE token_hash = ?",
        [token_hash],
    )
    if row is None:
        return None
    return TokenRecord(row["user_id"], row["token_hash"], row["expires_at"])


def _delete_token(conn: sqlite3.Connection, table_key: str, token_hash: str) -> None:
    table = _TOKEN_TABLES[table_key]
    conn.execute(
        f"DELETE FROM {table} WHERE token_hash = ?",
        (token_hash,),
    )


def _delete_tokens_for_user(conn: sqlite3.Connection, table_key: str, user_id: int) -> None:
    table = _TOKEN_TABLES[table_key]
    conn.execute(
        f"DELETE FROM {table} WHERE user_id = ?",
        (user_id,),
    )


def _get_active_token_for_user(conn: sqlite3.Connection, table_key: str, user_id: int) -> Optional[TokenRecord]:
    table = _TOKEN_TABLES[table_key]
    row = _fetch_row(
        conn,
        (f"SELECT user_id, token_hash, expires_at FROM {table} WHERE user_id = ? ORDER BY expires_at DESC LIMIT 1"),
        [user_id],
    )
    if row is None:
        return None
    expires = parse_iso(row["expires_at"])
    if expires < _now():
        return None
    return TokenRecord(row["user_id"], row["token_hash"], row["expires_at"])


def get_active_email_verification_token(conn: sqlite3.Connection, user_id: int) -> Optional[TokenRecord]:
    return _get_active_token_for_user(conn, "email", user_id)


def get_active_password_reset_token(conn: sqlite3.Connection, user_id: int) -> Optional[TokenRecord]:
    return _get_active_token_for_user(conn, "reset", user_id)


def mark_user_verified(conn: sqlite3.Connection, user_id: int) -> None:
    conn.execute(
        "UPDATE users SET is_verified = 1 WHERE id = ?",
        (user_id,),
    )


def update_user_password(conn: sqlite3.Connection, user_id: int, password_hash: str, password_salt: str) -> None:
    conn.execute(
        "UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?",
        (password_hash, password_salt, user_id),
    )


def create_email_verification_token(
    conn: sqlite3.Connection, *, user_id: int, token_hash: str, expires_at: str
) -> None:
    _delete_tokens_for_user(conn, "email", user_id)
    _insert_token(conn, "email", user_id=user_id, token_hash=token_hash, expires_at=expires_at)


def get_email_verification_token(conn: sqlite3.Connection, token_hash: str) -> Optional[TokenRecord]:
    return _get_token(conn, "email", token_hash)


def delete_email_verification_token(conn: sqlite3.Connection, token_hash: str) -> None:
    _delete_token(conn, "email", token_hash)


def delete_email_verification_tokens_for_user(conn: sqlite3.Connection, user_id: int) -> None:
    _delete_tokens_for_user(conn, "email", user_id)


def create_password_reset_token(conn: sqlite3.Connection, *, user_id: int, token_hash: str, expires_at: str) -> None:
    _delete_tokens_for_user(conn, "reset", user_id)
    _insert_token(conn, "reset", user_id=user_id, token_hash=token_hash, expires_at=expires_at)


def get_password_reset_token(conn: sqlite3.Connection, token_hash: str) -> Optional[TokenRecord]:
    return _get_token(conn, "reset", token_hash)


def delete_password_reset_token(conn: sqlite3.Connection, token_hash: str) -> None:
    _delete_token(conn, "reset", token_hash)


def delete_password_reset_tokens_for_user(conn: sqlite3.Connection, user_id: int) -> None:
    _delete_tokens_for_user(conn, "reset", user_id)
