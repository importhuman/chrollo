import base64
from unittest.mock import MagicMock, patch

from backend.app.services.detection import detect_books, encode_image


def test_encode_image(tmp_path):
    image_file = tmp_path / "test.jpg"
    image_file.write_bytes(b"fake-image-data")

    encoded = encode_image(str(image_file))
    expected = base64.b64encode(b"fake-image-data").decode("utf-8")

    assert encoded == expected


@patch("backend.app.services.detection.completion")
def test_detect_books(mock_completion, tmp_path):
    image_file = tmp_path / "test.jpg"
    image_file.write_bytes(b"fake-image-data")

    mock_response = MagicMock()
    mock_choice = MagicMock()
    mock_choice.message.content = (
        '{"books": [{"title": "Test Book", "author": "Test Author"}]}'
    )
    mock_response.choices = [mock_choice]
    mock_completion.return_value = mock_response

    user_message = "Please identify the books in this image."
    result, raw_json = detect_books(str(image_file), user_message=user_message)

    assert len(result.books) == 1
    assert result.books[0].title == "Test Book"
    assert result.books[0].author == "Test Author"
    assert raw_json == '{"books": [{"title": "Test Book", "author": "Test Author"}]}'
    assert (
        mock_completion.call_args.kwargs["messages"][1]["content"][0]["text"]
        == user_message
    )
