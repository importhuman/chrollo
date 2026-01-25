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
