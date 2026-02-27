import os
from pathlib import Path

import pytest

from backend.app.services.enrichment import enrich_book, fetch_cover


def _is_valid_isbn(value: str | None) -> bool:
    if not value:
        return False
    digits = value.replace("-", "").strip()
    return digits.isdigit() and len(digits) in (10, 13)


@pytest.mark.integration
@pytest.mark.skipif(
    os.environ.get("OPENLIBRARY_NETWORK") != "1",
    reason="Integration test requires outbound network access",
)
def test_enrich_book_hits_openlibrary() -> None:
    result = enrich_book("The Hobbit", "J.R.R. Tolkien")

    assert "Hobbit" in result.title
    assert "Tolkien" in result.author
    assert _is_valid_isbn(result.isbn)
    assert result.confidence > 0


@pytest.mark.integration
@pytest.mark.skipif(
    os.environ.get("OPENLIBRARY_NETWORK") != "1",
    reason="Integration test requires outbound network access",
)
def test_enrich_book_with_title_only() -> None:
    result = enrich_book("The Hobbit")

    assert result.title == "The Hobbit"
    assert _is_valid_isbn(result.isbn)
    assert result.confidence > 0


@pytest.mark.integration
@pytest.mark.skipif(
    os.environ.get("OPENLIBRARY_NETWORK") != "1",
    reason="Integration test requires outbound network access",
)
@pytest.mark.anyio
async def test_fetch_cover_downloads_isbn(tmp_path: Path) -> None:
    isbn = "9781101075296"
    covers_dir = tmp_path / "covers"
    path = await fetch_cover(isbn, str(covers_dir))

    assert path is not None
    result_path = Path(path)
    assert result_path.exists()
    assert result_path.name == f"{isbn}.jpg"
