# Migrate from SQLite to PostgreSQL (psycopg v3, UUID PKs)

## Context
The app exposes sequential integer IDs in API responses (leaks record count/order) and uses SQLite which is single-writer (will bottleneck under concurrent multi-user load). Since the app is heading toward deployment with multiple users, we migrate to PostgreSQL with UUID primary keys using psycopg v3 in sync mode.

---

## Task 0: Local Dev Setup

### Docker Compose — `docker-compose.yml` (new)
```yaml
services:
  db:
    image: postgres:18
    ports:
      - "5432:5432"
    environment:
      POSTGRES_DB: chrollo
      POSTGRES_USER: chrollo
      POSTGRES_PASSWORD: chrollo
    volumes:
      - pgdata:/var/lib/postgresql/data
      - ./backend/sql/schema.sql:/docker-entrypoint-initdb.d/01-schema.sql
volumes:
  pgdata:
```

### Config — `backend/app/config.py`
- Replace `DEFAULT_DB_PATH` / `get_db_path()` with `get_database_url()`:
  - Env var: `DATABASE_URL`
  - Default: `postgresql://chrollo:chrollo@localhost:5432/chrollo`
- Remove `is_db_initialized()` file-path logic (PG manages its own state)

### Dependencies — `pyproject.toml`
- Add: `psycopg[binary]>=3.2`, `psycopg_pool>=3.2`
- Remove at end: no sqlite3 imports remain in app code

### Config — `backend/app/config.py` (pool size)
- Add: `DEFAULT_DB_POOL_SIZE = 10`
- Add: `get_db_pool_size() -> int` reading `CHROLLO_DB_POOL_SIZE` env var (default 10)

### Makefile
- Add: `db-up` (docker compose up -d), `db-down` (docker compose down)
- Add: `db-seed` — runs `scripts/seed-user.py` to insert a verified dev user (see Task 9)
- Update: `db-init` → runs `psql` with schema.sql against the container
- Tests: add `DATABASE_URL` env override for test fixtures

---

## Task 1: Schema — `backend/sql/schema.sql`

Rewrite from SQLite dialect to PostgreSQL dialect.

### Key changes
| SQLite                                    | PostgreSQL                                    |
|-------------------------------------------|-----------------------------------------------|
| `INTEGER PRIMARY KEY` (rowid alias)       | `UUID PRIMARY KEY DEFAULT gen_random_uuid()`  |
| `TEXT NOT NULL DEFAULT (strftime(...))`    | `TIMESTAMPTZ NOT NULL DEFAULT now()`          |
| `INTEGER NOT NULL DEFAULT 0` (boolean)    | `BOOLEAN NOT NULL DEFAULT FALSE`              |
| `PRAGMA foreign_keys = ON`                | Remove (always on in PG)                      |
| `sqlite_master`                           | `information_schema.tables`                   |

### Full new schema
```sql
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_token TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS email_verification_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stored_path TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS detections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  image_id UUID NOT NULL REFERENCES images(id) ON DELETE CASCADE,
  model TEXT NOT NULL,
  raw_json TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS books (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  detection_id UUID NOT NULL REFERENCES detections(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  isbn TEXT,
  notes TEXT,
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_user_id ON email_verification_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_id ON password_reset_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_images_user_id ON images(user_id);
CREATE INDEX IF NOT EXISTS idx_detections_user_id ON detections(user_id);
CREATE INDEX IF NOT EXISTS idx_books_user_id ON books(user_id);
CREATE INDEX IF NOT EXISTS idx_detections_image_id ON detections(image_id);
CREATE INDEX IF NOT EXISTS idx_books_detection_id ON books(detection_id);
```

Note: `metadata` column changes from `TEXT` to `JSONB` (native PG JSON with indexing).

---

## Task 2: Database Module — `backend/app/database.py`

Complete rewrite. Replace `sqlite3` with `psycopg` + `psycopg_pool`.

### Connection pool
```python
import psycopg
import psycopg.rows
from psycopg_pool import ConnectionPool
from contextlib import contextmanager

from backend.app import config

# Module-level pool, initialized by init_pool() / closed by close_pool().
_pool: ConnectionPool | None = None


def init_pool() -> None:
    """Create the module-level connection pool. Call once at app startup."""
    global _pool
    _pool = ConnectionPool(
        conninfo=config.get_database_url(),
        min_size=1,
        max_size=config.get_db_pool_size(),
        kwargs={"row_factory": psycopg.rows.dict_row},
    )


def close_pool() -> None:
    """Close the module-level connection pool. Call once at app shutdown."""
    global _pool
    if _pool is not None:
        _pool.close()
        _pool = None


@contextmanager
def connect():
    """Acquire a connection from the pool, auto-commit on success, rollback on error."""
    if _pool is None:
        raise RuntimeError("Connection pool not initialized. Call init_pool() first.")
    with _pool.connection() as conn:
        yield conn
```

### App lifespan integration — `backend/app/main.py`
```python
from backend.app.database import init_pool, close_pool

@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    init_pool()
    yield
    close_pool()
```

Key differences from current code:
- `psycopg_pool.ConnectionPool` manages a pool of connections instead of opening/closing per request
- Pool size configurable via `CHROLLO_DB_POOL_SIZE` env var (default 10)
- `psycopg.rows.dict_row` replaces `sqlite3.Row` + the `row_factory` juggling in `users.py`
- `psycopg` uses `%s` placeholders (not `?`)
- No `PRAGMA foreign_keys` needed
- `cursor.lastrowid` → `RETURNING id` clause in INSERT queries
- `connect()` no longer takes a `conninfo` argument — it draws from the pool
- `pool.connection()` context manager handles commit on success and rollback on error by default

### Query changes across all helpers

| Function               | Current (SQLite)           | New (PG)                                          |
|------------------------|----------------------------|---------------------------------------------------|
| `insert_image`         | `cursor.lastrowid`         | `INSERT ... RETURNING id`                         |
| `insert_detection`     | `cursor.lastrowid`         | `INSERT ... RETURNING id`                         |
| `insert_books`         | `conn.executemany(...)`    | `cursor.executemany(...)` or loop with `execute()` |
| `list_books`           | `row_factory` juggling     | `dict_row` set on connection                      |
| `is_db_initialized`    | check file + `sqlite_master` | `SELECT FROM information_schema.tables`          |
| `db_has_required_tables` | `sqlite_master`          | `information_schema.tables`                       |

### Parameter placeholder migration
Every `?` in SQL strings → `%s`. Affects files:
- `backend/app/database.py` — all queries
- `backend/app/services/users.py` — all queries
- `backend/app/services/library.py` — all queries
- `backend/app/services/metadata.py` — line 118
- `backend/app/middleware/auth.py` — line 96

### Return type changes
All IDs become `uuid.UUID` (or `str` after casting). Functions returning `int` IDs:
- `insert_image() -> int` → `insert_image() -> str`
- `insert_detection() -> int` → `insert_detection() -> str`
- `create_user() -> int` → `create_user() -> str` (in `users.py:82`)

---

## Task 3: Services Layer Changes

### `backend/app/services/users.py`
- Replace all `sqlite3.Connection` type hints → `psycopg.Connection`
- Replace all `sqlite3.Row` → `dict` (from `dict_row`)
- Remove `_row_factory` context manager (no longer needed)
- `_fetch_row` / `_fetch_rows`: simplify (dict_row handles it)
- `user_id: int` → `user_id: str` everywhere
- `Session.user_id: int` → `Session.user_id: str`
- `TokenRecord.user_id: int` → `TokenRecord.user_id: str`
- `create_user()` return: use `RETURNING id` → return `str(row["id"])`
- All `?` → `%s`
- Timestamp handling: PG returns `datetime` objects natively, so `_parse_iso()` can be simplified or removed

### `backend/app/services/library.py`
- `sqlite3` import → `psycopg`
- `_row_to_book()`: `row` is now a `dict` (no change to access pattern)
- `update_book_metadata(book_id: int)` → `book_id: str`
- `delete_book(book_id: int)` → `book_id: str`
- All `?` → `%s`

### `backend/app/services/metadata.py`
- `sqlite3.Connection` → `psycopg.Connection`
- `user_id: int` → `user_id: str`
- Line 118: `?` → `%s`

### `backend/app/services/persistence.py`
- Return type: `int` → `str`
- `insert_image`, `insert_detection` now return `str` (UUID)

### `backend/app/middleware/auth.py`
- `sqlite3` references → `psycopg`
- `user_id: int` in `AuthenticatedUser` → `user_id: str`
- Session cache values: `int` → `str`
- Line 96 SQL: `?` → `%s`

---

## Task 4: Schemas & API — `backend/app/schemas.py`, `backend/app/main.py`

### schemas.py
- `Book.id: int | None` → `str | None`
- `PersistDraftResponse.detection_id: int` → `str`

### main.py
- Add `init_pool()` / `close_pool()` calls in the app lifespan (see Task 2)
- Remove all `config.get_db_path()` calls — `connect()` now draws from the pool (no arg)
- Every `with connect(db_path) as conn:` → `with connect() as conn:`
- `user.user_id` comparisons: now `str` instead of `int`
- `user_id=1` default in CLI → needs a real user UUID or removal
- All `sqlite3` imports removed
- `IntegrityError`: `sqlite3.IntegrityError` → `psycopg.errors.UniqueViolation`

---

## Task 5: CLI — `backend/cli.py`
- `is_db_initialized` check: update to use PG connection test
- `user_id=1` hardcoded → either remove CLI multi-user support or require a user flag

---

## Task 6: Frontend — minimal changes

### `frontend/src/api.ts`
- `BookRow.id: number` → `string`

### No other frontend changes
The frontend already types `DetectedBook.id` as `string` and `AssistantMessage.id` as `string`. Only `BookRow` in `api.ts` has `number`.

---

## Task 7: Test Infrastructure

### Fixture strategy
Replace `sqlite3.connect(tmp_path / "library.db")` with a real PG test database.

Add a `conftest.py` at `backend/tests/conftest.py`:
```python
import os
import psycopg
import psycopg.rows
import pytest

TEST_DB_URL = os.environ.get(
    "TEST_DATABASE_URL",
    "postgresql://chrollo:chrollo@localhost:5432/chrollo_test"
)

@pytest.fixture
def db_conn():
    """Provide a connection inside a transaction that rolls back after test."""
    conn = psycopg.connect(TEST_DB_URL, row_factory=psycopg.rows.dict_row)
    conn.execute("BEGIN")
    yield conn
    conn.rollback()
    conn.close()
```

Each test gets a transactional connection that rolls back — no schema re-creation per test, fast isolation.

### Pool in tests
Tests that exercise code calling `database.connect()` (e.g., API integration tests via `TestClient`) need the pool initialized. The `conftest.py` should include a session-scoped fixture that calls `init_pool()` / `close_pool()` with `TEST_DATABASE_URL` set in the environment before importing app code. Unit tests that receive the `db_conn` fixture directly bypass the pool.

### Docker Compose test DB
Add a `chrollo_test` database to docker-compose (or create it in an init script).

### Test file changes
All 8 test files need updating:
- `test_api.py` — `_init_db` replaced with PG fixture, all `sqlite3.connect` → use `db_conn` fixture or `psycopg.connect`
- `test_security.py` — same pattern
- `test_database.py` — tests database helpers against PG
- `test_library_service.py` — `_seed_library` uses PG
- `test_persistence_service.py` — all 3 test functions
- `test_schema_sql.py` — validate PG schema tables via `information_schema`
- `test_cli.py` — CLI tests use PG
- `test_users_service.py` — `_prepare_db` uses PG

### Hardcoded int IDs in tests
- `user_id=1` → insert a user and capture the returned UUID
- `assert isinstance(detection_id, int)` → `assert isinstance(detection_id, str)`
- Direct SQL assertions: all `?` → `%s`

---

## Task 8: Makefile & Config Cleanup

### Makefile updates
- `db-up`: `docker compose up -d`
- `db-down`: `docker compose down`
- `db-init`: `docker compose exec db psql -U chrollo -d chrollo -f /docker-entrypoint-initdb.d/01-schema.sql`
- `backend-test`: prepend `TEST_DATABASE_URL=...` or rely on default

### config.py cleanup
- Remove: `DEFAULT_DB_PATH`, `get_db_path()`
- Add: `DEFAULT_DATABASE_URL`, `get_database_url()`
- Remove: file-existence checks in `is_db_initialized`

### .env.example (new)
```
DATABASE_URL=postgresql://chrollo:chrollo@localhost:5432/chrollo
CHROLLO_DB_POOL_SIZE=10
CHROLLO_PASSWORD_PEPPER=dev-pepper-chrollo
```

---

## Task 9: Dev Seed — two-step approach

Insert a pre-verified dev user with fully deterministic, reusable data.

### Strategy
1. **One-time generator** — `scripts/generate-seed-sql.py` hashes the password via argon2 (which includes internal random bytes) and writes a `backend/sql/seed.sql` file with hardcoded values.
2. **Committed `.sql` file** — `backend/sql/seed.sql` is checked into git. `make db-seed` runs it via `psql` — no Python needed at runtime.
3. **Regeneration** — if the dev pepper changes, re-run the generator script locally to re-create `seed.sql`.

### Constants
- Dev pepper: `dev-pepper-chrollo` (documented in `.env.example`)
- Email: `abc@xyz.com`
- Password: `12345678`
- Salt: `dev-seed-constant-salt`
- User UUID: `00000000-0000-4000-a000-000000000001` (fixed, so FK references are stable)

### `scripts/generate-seed-sql.py`
```python
"""Generate backend/sql/seed.sql with a pre-hashed dev user."""
import os
import sys

os.environ.setdefault("CHROLLO_PASSWORD_PEPPER", "dev-pepper-chrollo")

from backend.app.services.auth import hash_password

SEED_UUID = "00000000-0000-4000-a000-000000000001"
SEED_EMAIL = "abc@xyz.com"
SEED_PASSWORD = "12345678"
SEED_SALT = "dev-seed-constant-salt"
OUTPUT = "backend/sql/seed.sql"


def main() -> None:
    password_hash = hash_password(SEED_PASSWORD, salt=SEED_SALT)

    sql = f"""-- Auto-generated by scripts/generate-seed-sql.py
-- Dev user: {SEED_EMAIL} / {SEED_PASSWORD}
-- Pepper used: {os.environ["CHROLLO_PASSWORD_PEPPER"]}
-- Re-run `make db-seed-generate` if the pepper changes.

INSERT INTO users (id, email, password_hash, password_salt, is_verified)
VALUES (
  '{SEED_UUID}',
  '{SEED_EMAIL}',
  '{password_hash}',
  '{SEED_SALT}',
  TRUE
)
ON CONFLICT (email) DO NOTHING;
"""
    with open(OUTPUT, "w") as f:
        f.write(sql)
    print(f"Wrote {OUTPUT}")


if __name__ == "__main__":
    main()
```

### `backend/sql/seed.sql` (generated, committed)
Example output:
```sql
-- Auto-generated by scripts/generate-seed-sql.py
-- Dev user: abc@xyz.com / 12345678
-- Pepper used: dev-pepper-chrollo
-- Re-run `make db-seed-generate` if the pepper changes.

INSERT INTO users (id, email, password_hash, password_salt, is_verified)
VALUES (
  '00000000-0000-4000-a000-000000000001',
  'abc@xyz.com',
  '$argon2id$v=19$m=65536,t=3,p=4$...',
  'dev-seed-constant-salt',
  TRUE
)
ON CONFLICT (email) DO NOTHING;
```

### Makefile target
```makefile
db-seed:
	docker compose exec db psql -U chrollo -d chrollo -f /docker-entrypoint-initdb.d/01-schema.sql
	docker compose exec -T db psql -U chrollo -d chrollo < backend/sql/seed.sql
```

Note: `db-seed` first ensures the schema is applied (idempotent `CREATE IF NOT EXISTS`), then inserts the seed user (`ON CONFLICT DO NOTHING`). Both steps are idempotent — safe to run repeatedly.

---

## Execution Order
1. **Task 0** — docker-compose, config, dependencies (`psycopg[binary]`, `psycopg_pool`)
2. **Task 1** — schema.sql rewrite
3. **Task 2** — database.py rewrite (connection pool)
4. **Task 3** — services layer (`users.py`, `library.py`, `metadata.py`, `persistence.py`, `auth.py`)
5. **Task 4** — schemas.py + main.py (lifespan pool init/close)
6. **Task 5** — CLI
7. **Task 6** — frontend
8. **Task 7** — tests
9. **Task 8** — Makefile, config cleanup, .env.example
10. **Task 9** — generate `seed.sql`, commit it, add `db-seed` Makefile target

## Verification
1. `docker compose up -d` — PG container starts
2. `make db-init` — schema applied
3. `make db-seed` — dev user seeded
4. `make check` — all backend + frontend tests pass
5. `make coverage` — update baseline
6. Manual: set `CHROLLO_PASSWORD_PEPPER=dev-pepper-chrollo`, log in as `abc@xyz.com` / `12345678`, scan a book, verify UUID IDs in API responses
7. No `sqlite3` imports remain in `backend/app/` (grep to confirm)
