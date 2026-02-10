"""Orchestrates multipurpose assistant turns with guarded tools and chat responses."""

from __future__ import annotations

import logging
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
from backend.app.services.llm_errors import format_llm_error

logger = logging.getLogger(__name__)

ASSISTANT_SYSTEM_PROMPT = """
You are Chrollo's AI library assistant. Stay friendly, concise, and helpful.
Guide people through organizing their shelf photos, understanding metadata, and
persisting books. When books are detected, summarise findings clearly. When no
image is provided, offer tips or ask a follow-up question. Never invent facts, and
always respect the allowed tool list.
"""


# TODO: see how else to sanitise
def sanitize_message(value: str | None) -> str:
    raw = value.strip() if value else ""
    sanitized = raw.replace("<script", "").replace("</script>", "")
    return sanitized


def _coerce_message_content(value: object) -> str:
    return value if isinstance(value, str) else ""


def _normalize_messages(messages: Sequence[dict[str, object]]) -> list[dict[str, str]]:
    normalized: list[dict[str, str]] = []
    for message in messages:
        role = (
            message.get("role") if isinstance(message.get("role"), str) else "assistant"
        )
        content = _coerce_message_content(message.get("content"))
        normalized.append({"role": role, "content": content})
    return normalized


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
        context.append("Detected books:\n- " + "\n- ".join(summaries))
    elif image_paths:
        context.append("No books were detected in the provided images.")
    return context


def _call_assistant_llm(messages: list[dict[str, str]]) -> str:
    response = completion(
        model=config.get_assistant_model(),
        messages=messages,
    )
    assistant_message = response.choices[0].message
    content = assistant_message.content
    if not isinstance(content, str):
        logger.debug(
            (
                "Non-text assistant reply received; "
                "coercing to empty string. "
                "content_type=%s assistant_message=%r"
            ),
            type(content).__name__,
            assistant_message,
        )
    return _coerce_message_content(content)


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

    previous_messages = _normalize_messages(state.messages)
    aggregated_books: list[Book] = []
    new_tool_logs: list[dict[str, object]] = []
    tool_messages: list[dict[str, str]] = []
    allowed_tools = config.get_allowed_tools()

    image_list = list(image_paths)
    if image_list:
        try:
            detection_result, raw_json = detect_books(
                [str(image_path) for image_path in image_list], payload
            )
        except Exception as exc:  # pragma: no cover - happy path only
            logger.exception("detect_books failed", exc_info=exc)
            error_text = format_llm_error(exc)
            return _handle_llm_failure(
                state=state,
                previous_messages=previous_messages,
                payload=payload,
                error_message=error_text,
                conversations_dir=conversations_dir,
            )
        book_objs = [Book(**book.model_dump()) for book in detection_result.books]
        book_dicts = [book.model_dump() for book in book_objs]
        aggregated_books.extend(book_objs)
        tool_log = {
            "tool": "detect_books",
            "image": None,
            "books": book_dicts,
            "raw_response": raw_json,
        }
        if tool_log["tool"] not in allowed_tools:
            raise DisallowedToolError(f"Tool {tool_log['tool']} is not approved")
        state.tool_logs.append(tool_log)
        new_tool_logs.append(tool_log)
        if book_objs:
            titles = ", ".join(
                f"{book.title or 'Untitled'} by {book.author or 'Unknown'}"
                for book in book_objs
            )
            summary = f"detect_books tool detected {len(book_objs)} book(s): {titles}."
        else:
            summary = "detect_books tool detected no books."
        tool_messages.append({"role": "assistant", "content": summary})

    context = _detection_context(aggregated_books, image_list)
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
    try:
        assistant_reply = _call_assistant_llm(llm_messages)
    except Exception as exc:  # pragma: no cover - happy path only
        logger.exception("assistant completion failed", exc_info=exc)
        error_text = format_llm_error(exc)
        assistant_reply = _compose_error_reply(error_text)

    state.latest_message = payload
    state.messages = previous_messages
    state.messages.append({"role": "user", "content": payload})
    state.messages.extend(tool_messages)
    state.messages.append({"role": "assistant", "content": assistant_reply})

    persist_conversation(conversations_dir, state)
    return state, aggregated_books, new_tool_logs


def _compose_error_reply(error_text: str) -> str:
    return f"I couldn't complete that request ({error_text}). Please try again shortly."


def _handle_llm_failure(
    *,
    state: ConversationState,
    previous_messages: list[dict[str, str]],
    payload: str,
    error_message: str,
    conversations_dir: Path,
) -> tuple[ConversationState, Sequence[Book], list[dict[str, object]]]:
    assistant_reply = _compose_error_reply(error_message)
    state.latest_message = payload
    state.messages = previous_messages
    state.messages.append({"role": "user", "content": payload})
    state.messages.append({"role": "assistant", "content": assistant_reply})
    persist_conversation(conversations_dir, state)
    return state, [], []
