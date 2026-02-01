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
    assert result.isbn is not None
    assert result.confidence > 0
