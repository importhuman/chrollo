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
