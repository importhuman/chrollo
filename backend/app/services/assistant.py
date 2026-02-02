"""Orchestrates tool-first assistant turns with sanitization and guarded tools."""

from __future__ import annotations

from pathlib import Path
from typing import Iterable, Sequence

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

DEFAULT_USER_MESSAGE = "Please identify the books in this image."


def sanitize_message(value: str | None) -> str:
    raw = value.strip() if value else ""
    sanitized = raw.replace("<script", "").replace("</script>", "")
    if not sanitized:
        return DEFAULT_USER_MESSAGE
    return sanitized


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

    state.messages.append({"role": "user", "content": payload})

    aggregated_books: list[Book] = []
    new_tool_logs: list[dict[str, object]] = []
    allowed_tools = config.get_allowed_tools()

    for image_path in image_paths:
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

    # Generate assistant summary message
    if aggregated_books:
        count = len(aggregated_books)
        msg_content = (
            f"I've detected {count} book{'s' if count != 1 else ''} in your image. "
            "Would you like to review and save them to your library?"
        )
    else:
        msg_content = (
            "I couldn't detect any books in that image. Could you try a clearer shot?"
        )

    state.messages.append({"role": "assistant", "content": msg_content})

    persist_conversation(conversations_dir, state)
    return state, aggregated_books, new_tool_logs
