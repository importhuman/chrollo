"""Orchestrates multipurpose assistant turns with guarded tools and chat responses."""

from __future__ import annotations

from pathlib import Path
from typing import Iterable, Sequence

from litellm import completion

from backend.app import config
from backend.app.middleware.security import DisallowedToolError
from backend.app.schemas import Book
from backend.app.services.conversations import (
    ConversationState,
    create_conversation,
    load_conversation,
    persist_conversation,
)
from backend.app.services.detection import detect_books

ASSISTANT_SYSTEM_PROMPT = """
You are Chrollo's AI library assistant. Stay friendly, concise, and helpful.
Guide people through organizing their shelf photos, understanding metadata, and
persisting books. When books are detected, summarise findings clearly. When no
image is provided, offer tips or ask a follow-up question. Never invent facts, and
always respect the allowed tool list.
"""

DETECTION_TRIGGER_KEYWORDS = {
    "scan",
    "detect",
    "identify",
    "books",
    "book",
    "shelf",
    "cover",
}


def sanitize_message(value: str | None) -> str:
    raw = value.strip() if value else ""
    sanitized = raw.replace("<script", "").replace("</script>", "")
    return sanitized


def _should_run_detection(
    message: str, image_paths: Iterable[Path]
) -> tuple[bool, list[Path]]:
    paths = list(image_paths)
    if not paths:
        return False, paths
    if not message:
        return True, paths
    normalized = message.lower()
    return any(keyword in normalized for keyword in DETECTION_TRIGGER_KEYWORDS), paths


def _detection_context(
    aggregated_books: list[Book], image_paths: list[Path]
) -> list[str]:
    context: list[str] = []
    if image_paths:
        context.append(f"Images provided: {len(image_paths)}")
    if aggregated_books:
        summaries = []
        for book in aggregated_books:
            title = book.title or "Untitled"
            author = book.author or "Unknown"
            summaries.append(f"{title} by {author}")
        context.append(f"Detected books: {', '.join(summaries)}")
    elif image_paths:
        context.append("No books were detected in the provided images.")
    return context


def _call_assistant_llm(messages: list[dict[str, str]]) -> str:
    response = completion(
        model=config.get_assistant_model(),
        messages=messages,
    )
    return response.choices[0].message.content


def run_assistant_turn(
    conversations_dir: Path,
    ttl_seconds: int,
    *,
    message: str | None,
    image_paths: Iterable[Path],
    conversation_id: str | None = None,
) -> tuple[ConversationState, Sequence[Book], list[dict[str, object]]]:
    payload = sanitize_message(message)
    if conversation_id:
        state = load_conversation(conversations_dir, conversation_id, ttl_seconds)
    else:
        state = create_conversation(conversations_dir, ttl_seconds)

    previous_messages = list(state.messages)
    aggregated_books: list[Book] = []
    new_tool_logs: list[dict[str, object]] = []
    allowed_tools = config.get_allowed_tools()

    detection_needed, image_list = _should_run_detection(payload, image_paths)
    if detection_needed:
        for image_path in image_list:
            detection_result, raw_json = detect_books(str(image_path), payload)
            book_objs = [Book(**book.model_dump()) for book in detection_result.books]
            book_dicts = [book.model_dump() for book in book_objs]
            aggregated_books.extend(book_objs)
            tool_log = {
                "tool": "detect_books",
                "image": image_path.name,
                "books": book_dicts,
                "raw_response": raw_json,
            }
            if tool_log["tool"] not in allowed_tools:
                raise DisallowedToolError(f"Tool {tool_log['tool']} is not approved")
            state.tool_logs.append(tool_log)
            new_tool_logs.append(tool_log)

    context = _detection_context(
        aggregated_books, image_list if detection_needed else []
    )
    user_prompt = payload or ""
    if context:
        prefix = "\n\n" if user_prompt else ""
        user_prompt = f"{user_prompt}{prefix}{' '.join(context)}".strip()

    if not user_prompt:
        user_prompt = "The user is exploring their library."

    llm_messages = [
        {"role": "system", "content": ASSISTANT_SYSTEM_PROMPT},
        *previous_messages,
        {"role": "user", "content": user_prompt},
    ]
    assistant_reply = _call_assistant_llm(llm_messages)

    state.latest_message = payload
    state.messages.append({"role": "user", "content": payload})
    state.messages.append({"role": "assistant", "content": assistant_reply})

    persist_conversation(conversations_dir, state)
    return state, aggregated_books, new_tool_logs
