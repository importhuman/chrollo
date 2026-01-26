import os
import subprocess
import sys
from pathlib import Path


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


def test_cli_requires_initialized_db(tmp_path):
    repo_root = Path(__file__).resolve().parents[2]
    script = repo_root / "backend" / "cli.py"
    db_path = tmp_path / "library.db"
    uploads_dir = tmp_path / "uploads"
    env = os.environ.copy()
    env["PYTHONPATH"] = str(repo_root)
    env["CHROLLO_DB_PATH"] = str(db_path)
    env["CHROLLO_UPLOADS_DIR"] = str(uploads_dir)

    result = subprocess.run(
        [sys.executable, str(script), "fake.jpg"],
        capture_output=True,
        text=True,
        env=env,
    )

    assert result.returncode == 1
    assert (
        "DB not initialized" in result.stdout or "DB not initialized" in result.stderr
    )
