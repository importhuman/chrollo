# Cover Download Pipeline Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Cache book covers after a detection is persisted, expose them via an auth-gated `/covers` endpoint, and give the UI a predictable URL so it can render cover art or fall back to a bundled placeholder.

**Architecture:** Covers are stored as disk files under a configurable `covers` directory next to existing data folders. An *async* helper in `enrichment.py` coordinates fetching from the Open Library Covers API, caching downloads, and writing short-lived JSON markers for repeated errors so we skip retries for two weeks. Persistence enqueues downloads right after the database insert finishes, and the FastAPI app mounts `StaticFiles` with a guard so only authenticated/front-end requests ever see the binary data.

**Tech Stack:** FastAPI, SQLite with raw SQL helpers, `httpx` for outbound HTTP, `pytest` for unit tests, FastAPI `StaticFiles`, and builtin `pathlib`/`json`/`time` helpers for filesystem/state tracking.

---

### Task 1: Describe caching expectations and write failing tests

**Files:**
- Create: `backend/tests/test_cover_service.py`
- Modify: `backend/app/services/enrichment.py`
- Modify: `backend/app/services/storage.py`

**Step 1: Write failing tests for caching flow**

```python
def test_fetch_cover_skips_existing(tmp_path):
    existing = tmp_path / "9781234567890.jpg"
    existing.write_bytes(b"cached")
    assert fetch_cover("9781234567890", tmp_path) == str(existing)

def test_fetch_cover_creates_marker_on_404(tmp_path, monkeypatch):
    response = httpx.Response(404, request=httpx.Request("GET", "https://covers.openlibrary.org/"))

    def fake_get(*args, **kwargs):
        return response

    monkeypatch.setattr(httpx, "get", fake_get)
    assert fetch_cover("0000000000000", tmp_path) is None
    assert (tmp_path / "0000000000000.404.json").exists()

def test_fetch_cover_respects_marker_ttl(tmp_path, monkeypatch):
    marker = tmp_path / "9999999999999.404.json"
    marker.write_text("{}")
    marker.utime((time.time(), time.time()))
    monkeypatch.setattr(httpx, "get", lambda *args, **kwargs: httpx.Response(200, content=b"ignored"))
    assert fetch_cover("9999999999999", tmp_path) is None
```

**Step 2: Run the tests to see them fail**

Run: `uv run pytest backend/tests/test_cover_service.py -v`
Expected: FAIL (helper and storage helpers absent, HTTPX patched but not invoked).

### Task 2: Add config + helper APIs for cover storage

**Files:**
- Modify: `backend/app/config.py`
- Modify: `backend/app/services/storage.py`
- Modify: `backend/app/services/enrichment.py`

**Step 1: Introduce covers directory config**

Define `DEFAULT_COVERS_DIR = Path("data/covers")` plus `get_covers_dir()` that reads `CHROLLO_COVERS_DIR`. This makes the directory configurable for tests.

**Step 2: Add helper paths**

Extend `storage.py` with `cover_path(covers_dir: str, isbn: str) -> Path`. The helper should ensure the parent directory exists and simply return `Path(covers_dir) / f"{isbn}.jpg"` so all callers share the same location logic.

**Step 3: Implement `fetch_cover(isbn, covers_dir)`**

- Skip work and return the `.jpg` path if the file already exists.
- Maintain a marker file `<isbn>.error.json` alongside each cover. After every fetch attempt, delete the marker on success or write/update it with `{"timestamp": time.time(), "status": response.status_code}` for any HTTP error so future requests skip retries for 14 days.
- If a marker exists and its timestamp is younger than 14 days (`marker_age = time.time() - json.loads(marker.read_text())["timestamp"]`), return `None` immediately to avoid retries.
- Otherwise issue an HTTP GET to `https://covers.openlibrary.org/b/isbn/{isbn}-L.jpg?default=false` using `httpx.AsyncClient` with `timeout=DEFAULT_TIMEOUT_SECONDS` and await the response.
- On 200, stream the content to the cover path (`cover_path.write_bytes(response.content)`) and delete any marker.
- On error (HTTP failure or exception), update the marker and return `None` so background tasks remain lightweight.

Add any necessary imports (`pathlib.Path`, `json`, `time`, `httpx`, config helper for timeout) so this function can live near the bottom of `enrichment.py`. Export this helper for other services.

### Task 3: Enqueue cover downloads after persistence

**Files:**
- Modify: `backend/app/services/persistence.py`
- Modify: `backend/app/main.py`

**Step 1: Track ISBNs after saving**

Inside `persist_detection_success`, after inserting books, collect the sanitized ISBNs (e.g., `isbn = book.isbn and book.isbn.strip()`) from `_filter_empty_books`. Return the list of ISBNs along with the `detection_id` so callers can queue downloads.

**Step 2: Trigger background HTTP work in `persist_draft`**

Update the `persist_draft` route to accept `background_tasks: BackgroundTasks`. After the success path (and before returning), call a new helper such as `background_tasks.add_task(fetch_cover, isbn, config.get_covers_dir())` for each ISBN that is not empty. Use `functools.partial` or a small wrapper to avoid calling it inline. Ensure these downloads run in the background so the route returns quickly.

**Step 3: Ensure `BackgroundTasks` is imported from FastAPI**

Add the necessary import and type hints to keep the route synchronous (FastAPI will still run the background tasks once the response is finalized). The helper can live in `persistence.py` so the tests can exercise it directly without needing the FastAPI layer.

### Task 4: Serve covers via StaticFiles with authentication guard

**Files:**
- Modify: `backend/app/main.py`
- Create: `backend/app/static/placeholder-cover.jpg` (or add a simple existing asset)

**Step 1: Mount StaticFiles**

After the existing middleware and routes, mount `StaticFiles(directory=config.get_covers_dir(), html=False)` at `/covers`. Wrap it with FastAPI's `Depends` or by reusing the SecurityMiddleware setup so only authenticated sessions (the ones hitting `/api/assistant`) can reach the files. If no explicit login dependency exists yet, create a lightweight `login_required` dependency that, for now, asserts the same headers/cookies the frontend already includes (for example `Authorization` or a stub `X-User`), and pass it to `StaticFiles` via `app.mount(..., dependencies=[Depends(login_required)])`.

**Step 2: Guard non-JPG requests**

Implement a custom Starlette `DispatchFunction` (or `Middleware`) that sits between `/covers` and StaticFiles, checks that the request path ends with `.jpg`, and if not returns a bundled placeholder image with `content-type: image/jpeg` and HTTP 200. This also gives us a chance to return the placeholder when the file is missing without leaking the 404. The placeholder can live under `backend/app/static/placeholder-cover.jpg` and its contents can be a tiny 1x1 pixel JPEG created manually.

**Step 3: Ensure placeholder is accessible**

Add the placeholder JPEG file to the repository (e.g., copy a minimal binary or generate one with a script), and use it in the guard logic so any invalid cover path just returns that asset.

### Task 5: Final verification + documentation

**Files:**
- Modify: `PROGRESS.md`
- Modify: `docs/plans/2026-01-23-library-organizer-roadmap.md`
- (Already touched files from previous tasks)

**Step 1: Run the cover-specific test suite**

Run: `uv run pytest backend/tests/test_cover_service.py -v`
Expected: PASS (covers exist, markers respected, HTTPX patched in tests, background tasks not executed in unit tests when helper called directly unless we explicitly call them).

**Step 2: Update progress docs**

Add a Task 7 entry to `PROGRESS.md` summarizing the cover download work and mark the checklist item in `docs/plans/2026-01-23-library-organizer-roadmap.md` as complete. Mention the new `/covers` endpoint and placeholder behavior.

**Step 3: Commit**

Run:
```
git add backend/app/services/enrichment.py backend/app/services/persistence.py backend/app/services/storage.py backend/app/config.py backend/app/main.py backend/tests/test_cover_service.py PROGRESS.md docs/plans/2026-01-23-library-organizer-roadmap.md backend/app/static/placeholder-cover.jpg
git commit -m "feat: add cover download pipeline"
```
