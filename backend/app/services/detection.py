import base64

from litellm import completion

from backend.app.schemas import DetectionResult

SYSTEM_PROMPT = """
You are a library organization assistant. Your task is to identify books
from images of bookshelves or individual covers. Extract the title and
author for every book you can clearly see.
If a field is unknown, use an empty string instead. Do not invent details.
Return the results in a strict JSON format matching this schema:
{
  "books": [
    {"title": "string", "author": "string"}
  ]
}
"""


def encode_image(image_path: str) -> str:
    """Return the base64-encoded contents of the image at `image_path`."""
    with open(image_path, "rb") as image_file:
        return base64.b64encode(image_file.read()).decode("utf-8")


def detect_books(
    image_path: str, model: str = "gemini/gemini-3-flash-preview"
) -> tuple[DetectionResult, str]:
    """Send the image to the LLM and parse the structured response."""
    base64_image = encode_image(image_path)

    response = completion(
        model=model,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {
                "role": "user",
                "content": [
                    {
                        "type": "text",
                        "text": "Please identify the books in this image.",
                    },
                    {
                        "type": "image_url",
                        "image_url": {"url": f"data:image/jpeg;base64,{base64_image}"},
                    },
                ],
            },
        ],
        response_format={"type": "json_object"},
    )

    content = response.choices[0].message.content
    return DetectionResult.model_validate_json(content), content
