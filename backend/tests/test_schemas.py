import pytest
import pytest
from pydantic import ValidationError

from backend.app.schemas import (
    Book,
    DetectionResult,
    DraftResponse,
    PersistDraftRequest,
    PersistDraftResponse,
)
    Book,
    DetectionResult,
    DraftResponse,
    PersistDraftRequest,
    PersistDraftResponse,
)


def test_book_schema():
    book = Book(title="The Hobbit", author="J.R.R. Tolkien")
    assert book.title == "The Hobbit"


def test_detection_result_schema():
    data = {"books": [{"title": "1984", "author": "George Orwell"}]}
    # Use modern Pydantic V2 validation
    result = DetectionResult.model_validate(data)
    assert len(result.books) == 1
    assert result.books[0].title == "1984"


def test_book_schema_missing_author():
    with pytest.raises(ValidationError):
        Book(title="Only Title")


def test_detection_result_schema_invalid_book():
    with pytest.raises(ValidationError):
        DetectionResult.model_validate({"books": [{"title": 123, "author": "Author"}]})


def test_draft_response_schema():
    payload = {"draft_id": "d1", "books": [{"title": "Sapiens", "author": "Harari"}]}
    response = DraftResponse.model_validate(payload)
    assert response.draft_id == "d1"
    assert len(response.books) == 1


def test_persist_draft_request_schema():
    payload = {
        "books": [{"title": "T1", "author": "A1"}, {"title": "T2", "author": "A2"}]
    }
    request = PersistDraftRequest.model_validate(payload)
    assert len(request.books) == 2


def test_persist_draft_response_schema():
    payload = {"detection_id": 42}
    response = PersistDraftResponse.model_validate(payload)
    assert response.detection_id == 42
