import base64

from litellm import completion

from backend.app import config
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
    image_path: str | list[str],
    user_message: str,
    model: str | None = None,
) -> tuple[DetectionResult, str]:
    """Send the image and user prompt to the LLM and parse the structured response."""
    image_paths = [image_path] if isinstance(image_path, str) else image_path
    model = model or config.get_assistant_model()
    image_model = config.get_image_model().strip()
    image_model_key = config.get_image_model_key().strip()
    if image_model and image_model_key:
        model = image_model

    user_content = [{"type": "text", "text": user_message}]
    for path in image_paths:
        base64_image = encode_image(path)
        user_content.append(
            {
                "type": "image_url",
                "image_url": {"url": f"data:image/jpeg;base64,{base64_image}"},
            }
        )

    local_llm_url = config.get_local_llm_url()

    completion_kwargs: dict[str, object] = {
        "model": model,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_content},
        ],
        "response_format": {"type": "json_object"},
    }

    if local_llm_url:
        completion_kwargs["base_url"] = local_llm_url
    else:
        completion_kwargs["api_key"] = image_model_key or config.get_llm_api_key()

    response = completion(**completion_kwargs)

    content = response.choices[0].message.content
    return DetectionResult.model_validate_json(content), content
