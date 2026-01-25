from backend.app.services.detection import encode_image


def test_encode_image(tmp_path):
    image_file = tmp_path / "test.jpg"
    image_file.write_bytes(b"fake-image-data")

    encoded = encode_image(str(image_file))

    assert isinstance(encoded, str)
    assert len(encoded) > 0
