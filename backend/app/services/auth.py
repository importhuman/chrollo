from __future__ import annotations

import hashlib
import secrets

from argon2 import PasswordHasher

from backend.app import config

_hasher = PasswordHasher()
_PEPPER: str | None = None


def _pepper() -> str:
    global _PEPPER
    if _PEPPER is None:
        _PEPPER = config.get_password_pepper()
    return _PEPPER


def hash_password(password: str, *, salt: str) -> str:
    return _hasher.hash(f"{password}{salt}{_pepper()}")


def verify_password(password: str, hashed: str, *, salt: str) -> bool:
    try:
        return _hasher.verify(hashed, f"{password}{salt}{_pepper()}")
    except Exception:
        return False


def generate_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def generate_salt() -> str:
    return secrets.token_urlsafe(16)
