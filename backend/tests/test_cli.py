import os
import sqlite3
import subprocess
import sys
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

import pytest

from backend import cli as backend_cli
from backend.app.schemas import DetectionResult


def test_cli_help():
    repo_root = Path(__file__).resolve().parents[2]
    script = repo_root / "backend" / "cli.py"
    env = os.environ.copy()
    env["PYTHONPATH"] = str(repo_root)

    result = subprocess.run(
        [sys.executable, str(script)],
        capture_output=True,
        text=True,
        env=env,
    )

    assert result.returncode == 1
    assert "Usage:" in result.stdout


def build_detection_result():
    return DetectionResult.model_validate(
        {
            "books": [
                {"title": "A Tale", "author": "Author"},
            ]
        }
    )


@patch("backend.cli.detect_books")
def test_cli_persists_detection(mock_detect, tmp_path, monkeypatch):
    repo_root = Path(__file__).resolve().parents[2]
    db_path = tmp_path / "library.db"
    uploads_dir = tmp_path / "uploads"
    os.makedirs(uploads_dir, exist_ok=True)

    monkeypatch.setenv("CHROLLO_DB_PATH", str(db_path))
    monkeypatch.setenv("CHROLLO_UPLOADS_DIR", str(uploads_dir))
    monkeypatch.setenv("PYTHONPATH", str(repo_root))

    schema = repo_root / "backend" / "sql" / "schema.sql"
    with closing(sqlite3.connect(db_path)) as conn:
        conn.executescript(schema.read_text(encoding="utf-8"))
        conn.execute(
            (
                "INSERT INTO users "
                "(id, email, password_hash, password_salt, is_verified) "
                "VALUES (?, ?, ?, ?, 1)"
            ),
            (1, "cli@example.com", "hash", "salt"),
        )
        conn.commit()

    result = build_detection_result()
    mock_detect.return_value = (result, '{"books": []}')

    image_path = tmp_path / "dummy.jpg"
    image_path.write_bytes(b"fake image")

    monkeypatch.setattr(sys, "argv", ["backend/cli.py", str(image_path)])

    backend_cli.main()

    with closing(sqlite3.connect(db_path)) as conn:
        assert conn.execute("SELECT COUNT(*) FROM images").fetchone()[0] == 1
        assert conn.execute("SELECT COUNT(*) FROM detections").fetchone()[0] == 1
        assert conn.execute("SELECT COUNT(*) FROM books").fetchone()[0] == 1


@patch("backend.cli.detect_books")
def test_cli_requires_initialized_db(mock_detect, tmp_path, monkeypatch, capsys):
    repo_root = Path(__file__).resolve().parents[2]
    db_path = tmp_path / "library.db"
    uploads_dir = tmp_path / "uploads"
    os.makedirs(uploads_dir, exist_ok=True)

    monkeypatch.setenv("CHROLLO_DB_PATH", str(db_path))
    monkeypatch.setenv("CHROLLO_UPLOADS_DIR", str(uploads_dir))
    monkeypatch.setenv("PYTHONPATH", str(repo_root))

    image_path = tmp_path / "dummy.jpg"
    image_path.write_bytes(b"fake image")

    monkeypatch.setattr(sys, "argv", ["backend/cli.py", str(image_path)])

    with pytest.raises(SystemExit) as excinfo:
        backend_cli.main()

    assert excinfo.value.code == 1
    captured = capsys.readouterr()
    assert "DB not initialized" in captured.out
    mock_detect.assert_not_called()
