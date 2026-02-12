import json
import time
from pathlib import Path

import httpx
import pytest

from backend.app.services import enrichment


class _DummyAsyncClient:
    def __init__(self, response: httpx.Response):
        self._response = response

    async def get(self, *args, **kwargs) -> httpx.Response:
        return self._response

    async def __aenter__(self) -> "_DummyAsyncClient":
        return self

    async def __aexit__(self, exc_type, exc, tb) -> None:
        return None


@pytest.mark.anyio
async def test_fetch_cover_skips_existing(tmp_path: Path):
    isbn = "9781234567890"
    cover_path = tmp_path / f"{isbn}.jpg"
    cover_path.write_bytes(b"cached")

    result = await enrichment.fetch_cover(isbn, str(tmp_path))

    assert result == str(cover_path)


@pytest.mark.anyio
async def test_fetch_cover_creates_marker_on_http_error(tmp_path: Path, monkeypatch):
    isbn = "0000000000000"
    response = httpx.Response(404)

    def fake_client(*args, **kwargs):
        return _DummyAsyncClient(response)

    monkeypatch.setattr(enrichment.httpx, "AsyncClient", fake_client)

    result = await enrichment.fetch_cover(isbn, str(tmp_path))

    assert result is None
    marker = tmp_path / f"{isbn}.error.json"
    assert marker.exists()
    payload = json.loads(marker.read_text())
    assert payload["status"] == 404


@pytest.mark.anyio
async def test_fetch_cover_respects_marker_ttl(tmp_path: Path, monkeypatch):
    isbn = "9999999999999"
    marker = tmp_path / f"{isbn}.error.json"
    marker.write_text(json.dumps({"timestamp": time.time(), "status": 500}))

    def fake_client(*args, **kwargs):
        return _DummyAsyncClient(httpx.Response(200, content=b"ignored"))

    monkeypatch.setattr(enrichment.httpx, "AsyncClient", fake_client)

    result = await enrichment.fetch_cover(isbn, str(tmp_path))

    assert result is None


@pytest.mark.anyio
async def test_fetch_cover_ignores_invalid_marker(tmp_path: Path, monkeypatch):
    isbn = "1111111111111"
    marker = tmp_path / f"{isbn}.error.json"
    marker.write_text("not-json")

    def fake_client(*args, **kwargs):
        return _DummyAsyncClient(httpx.Response(200, content=b"cover"))

    monkeypatch.setattr(enrichment.httpx, "AsyncClient", fake_client)

    result = await enrichment.fetch_cover(isbn, str(tmp_path))

    assert result is not None
    assert Path(result).exists()
    assert not marker.exists()


@pytest.mark.anyio
async def test_fetch_cover_handles_httpx_error(tmp_path: Path, monkeypatch):
    isbn = "2222222222222"

    class _ErrorClient:
        async def get(self, *args, **kwargs):
            raise httpx.RequestError("boom")

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb):
            return None

    monkeypatch.setattr(
        enrichment.httpx, "AsyncClient", lambda *args, **kwargs: _ErrorClient()
    )

    result = await enrichment.fetch_cover(isbn, str(tmp_path))

    assert result is None
    marker = tmp_path / f"{isbn}.error.json"
    assert marker.exists()
