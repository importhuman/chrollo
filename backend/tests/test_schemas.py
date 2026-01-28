import pytest
from pydantic import ValidationError

from backend.app.schemas import (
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


def test_draft_response_schema_includes_books_list():
    payload = {
        "draft_id": "draft-123",
        "books": [
            {"title": "The Pragmatic Programmer", "author": "Andrew Hunt"},
        ],
    }
    response = DraftResponse.model_validate(payload)
    assert response.draft_id == "draft-123"
    assert len(response.books) == 1
    assert response.books[0].title == "The Pragmatic Programmer"


def test_persist_draft_request_accepts_books():
    payload = {
        "books": [
            {"title": "Clean Code", "author": "Robert C. Martin"},
            {"title": "Refactoring", "author": "Martin Fowler"},
        ]
    }
    request = PersistDraftRequest.model_validate(payload)
    assert len(request.books) == 2
    assert request.books[1].author == "Martin Fowler"


def test_persist_draft_response_returns_detection_id():
    response = PersistDraftResponse.model_validate({"detection_id": 42})
    assert response.detection_id == 42
