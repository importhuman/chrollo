import httpx
import pytest

from backend.app.services.enrichment import EnrichmentResult, enrich_book


class _FakeResponse:
    def __init__(self, payload: dict):
        self._payload = payload

    def raise_for_status(self) -> None:
        return None

    def json(self) -> dict:
        return self._payload


def test_enrich_book_returns_match_with_isbn(monkeypatch: pytest.MonkeyPatch) -> None:
    payload = {
        "docs": [
            {
                "title": "1984",
                "author_name": ["George Orwell"],
                "isbn": ["0451524934", "9780451524935"],
            }
        ]
    }

    def fake_get(url: str, params: dict, timeout: float):
        assert url == "https://openlibrary.org/search.json"
        assert params["limit"] == 1
        return _FakeResponse(payload)

    monkeypatch.setattr(httpx, "get", fake_get)

    result = enrich_book("1984", "George Orwell")

    assert isinstance(result, EnrichmentResult)
    assert result.title == "1984"
    assert result.author == "George Orwell"
    assert result.isbn == "9780451524935"
    assert result.confidence >= 0.8


def test_enrich_book_handles_http_error(monkeypatch: pytest.MonkeyPatch) -> None:
    def fake_get(*args, **kwargs):
        raise httpx.ConnectError("boom")

    monkeypatch.setattr(httpx, "get", fake_get)

    result = enrich_book("Unknown", "Unknown")

    assert result.title == "Unknown"
    assert result.author == "Unknown"
    assert result.isbn is None
    assert result.confidence == 0.0


def test_enrich_book_needs_title(monkeypatch: pytest.MonkeyPatch) -> None:
    called = False

    def fake_get(*args, **kwargs):
        nonlocal called
        called = True
        raise AssertionError("Should not call httpx when no title")

    monkeypatch.setattr(httpx, "get", fake_get)

    result = enrich_book(author="Mysterious Author")

    assert not called
    assert result.title == ""
    assert result.author == "Mysterious Author"
    assert result.isbn is None
    assert result.confidence == 0.0
