import sqlite3
from pathlib import Path

from backend.app.database import REQUIRED_TABLES


def test_schema_sql_creates_tables(tmp_path):
    db_path = tmp_path / "test.db"
    conn = sqlite3.connect(db_path)
    schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
    conn.executescript(schema)

    rows = conn.execute(
        "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
    ).fetchall()
    names = {r[0] for r in rows}
    assert REQUIRED_TABLES.issubset(names)
