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


@patch("backend.app.services.detection.completion")
def test_detect_books_accepts_multiple_images_in_one_request(mock_completion, tmp_path):
    image_one = tmp_path / "one.jpg"
    image_two = tmp_path / "two.jpg"
    image_one.write_bytes(b"fake-one")
    image_two.write_bytes(b"fake-two")

    mock_response = MagicMock()
    mock_choice = MagicMock()
    mock_choice.message.content = '{"books": []}'
    mock_response.choices = [mock_choice]
    mock_completion.return_value = mock_response

    detect_books([str(image_one), str(image_two)], user_message="scan")

    content_parts = mock_completion.call_args.kwargs["messages"][1]["content"]
    image_parts = [part for part in content_parts if part.get("type") == "image_url"]
    assert len(image_parts) == 2
