from pathlib import Path

from backend.app.services.storage import copy_image_to_uploads


def test_copy_image_to_uploads(tmp_path):
    uploads = tmp_path / "uploads"
    src = tmp_path / "cover.jpg"
    src.write_bytes(b"fake-image")

    stored_path = copy_image_to_uploads(str(src), str(uploads))

    dest = Path(stored_path)
    assert dest.exists()
    assert dest.read_bytes() == b"fake-image"
    assert dest.parent == uploads
