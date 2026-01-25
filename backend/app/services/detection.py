import base64


def encode_image(image_path: str) -> str:
    """Return the base64-encoded contents of the image at `image_path`."""
    with open(image_path, "rb") as image_file:
        return base64.b64encode(image_file.read()).decode("utf-8")
