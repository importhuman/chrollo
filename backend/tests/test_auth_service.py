from backend.app.services.auth import (
    generate_salt,
    generate_token,
    hash_password,
    verify_password,
)


def test_hash_and_verify_password(monkeypatch):
    monkeypatch.setenv("CHROLLO_PASSWORD_PEPPER", "test-pepper")
    salt = generate_salt()
    hashed = hash_password("correct-horse-battery-staple", salt=salt)

    assert verify_password("correct-horse-battery-staple", hashed, salt=salt)
    assert not verify_password("wrong-password", hashed, salt=salt)


def test_generate_token_and_salt_are_non_empty():
    assert generate_token()
    assert generate_salt()
