from backend.app.schemas import Book, DetectionResult


def test_book_schema():
    book = Book(title="The Hobbit", author="J.R.R. Tolkien")
    assert book.title == "The Hobbit"


def test_detection_result_schema():
    data = {"books": [{"title": "1984", "author": "George Orwell"}]}
    result = DetectionResult(**data)
    assert len(result.books) == 1
