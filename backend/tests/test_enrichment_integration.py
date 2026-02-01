import os

import pytest

from backend.app.services.enrichment import enrich_book


@pytest.mark.integration
@pytest.mark.skipif(
    os.environ.get("OPENLIBRARY_NETWORK") != "1",
    reason="Integration test requires outbound network access",
)
def test_enrich_book_hits_openlibrary() -> None:
    result = enrich_book("The Hobbit", "J.R.R. Tolkien")

    assert "Hobbit" in result.title
    assert "Tolkien" in result.author
    assert result.isbn == "9780618150823"
    assert result.confidence > 0


@pytest.mark.integration
@pytest.mark.skipif(
    os.environ.get("OPENLIBRARY_NETWORK") != "1",
    reason="Integration test requires outbound network access",
)
def test_enrich_book_with_title_only() -> None:
    result = enrich_book("The Hobbit")

    assert result.title == "The Hobbit"
    assert result.isbn == "9780618150823"
    assert result.confidence > 0


@pytest.mark.integration
@pytest.mark.skipif(
    os.environ.get("OPENLIBRARY_NETWORK") != "1",
    reason="Integration test requires outbound network access",
)
def test_enrich_book_with_author_only() -> None:
    result = enrich_book(author="J.R.R. Tolkien")

    assert "Lord of the Rings" in result.title
    assert result.isbn == "9780553456530"
    assert result.confidence > 0
