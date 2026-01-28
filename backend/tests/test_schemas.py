import pytest
from pydantic import ValidationError

from backend.app.schemas import Book, DetectionResult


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
