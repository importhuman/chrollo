"""Orchestrates multipurpose assistant turns with guarded tools and chat responses."""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Iterable, Sequence

from litellm import completion

from backend.app import config
from backend.app.middleware.security import DisallowedToolError
from backend.app.schemas import Book
from backend.app.services import tools
from backend.app.services.conversations import (
    ConversationState,
    create_conversation,
    load_conversation,
    persist_conversation,
)
from backend.app.services.detection import detect_books
from backend.app.services.llm_errors import format_llm_error

logger = logging.getLogger(__name__)

MAX_TOOL_TURNS = 5
WRITE_TOOLS = {"add_books", "update_books", "delete_books"}

_PROMPT_PATH = Path("backend/app/prompts/assistant.md")
_SYSTEM_PROMPT_CACHE: str | None = None


def _load_system_prompt() -> str:
    global _SYSTEM_PROMPT_CACHE
    if _SYSTEM_PROMPT_CACHE is None:
        _SYSTEM_PROMPT_CACHE = _PROMPT_PATH.read_text(encoding="utf-8")
    return _SYSTEM_PROMPT_CACHE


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


def _call_assistant_llm(
    messages: list[dict[str, str]],
    *,
    tool_definitions: list[dict[str, object]] | None = None,
) -> object:
    payload = {
        "model": config.get_assistant_model(),
        "messages": messages,
    }
    payload["api_key"] = config.get_llm_api_key()
    if tool_definitions:
        payload["tools"] = tool_definitions
        payload["tool_choice"] = "auto"
    response = completion(**payload)
    logger.debug("completion response=%r", response)
    return response


def _latest_list_books_cache(
    tool_logs: Sequence[dict[str, object]],
) -> dict[str, object] | None:
    for log in reversed(tool_logs):
        tool = log.get("tool")
        if tool in WRITE_TOOLS:
            return None
        if tool == "list_books":
            return log
    return None


def _list_books_guard_prompt(tool_log: dict[str, object]) -> str:
    count = None
    raw_response = tool_log.get("raw_response")
    if isinstance(raw_response, str):
        try:
            payload = json.loads(raw_response)
        except json.JSONDecodeError:
            payload = None
        if isinstance(payload, dict):
            value = payload.get("count")
            if isinstance(value, int):
                count = value
    suffix = f" (last count: {count})" if count is not None else ""
    return (
        "You already have a recent list_books result"
        f"{suffix}; avoid calling list_books unless the user requests a refresh."
    )


def _dispatch_tool_calls(
    tool_calls: list[object],
    *,
    user_id: int,
    allowed_tools: set[str],
) -> tuple[list[dict[str, object]], list[dict[str, str]], list[Book]]:
    tool_logs: list[dict[str, object]] = []
    tool_messages: list[dict[str, str]] = []
    tool_books: list[Book] = []
    for call in tool_calls:
        if isinstance(call, dict):
            function = call.get("function")
            tool_name = function.get("name") if isinstance(function, dict) else None
            arguments = (
                function.get("arguments") if isinstance(function, dict) else None
            )
        else:
            function = getattr(call, "function", None)
            tool_name = getattr(function, "name", None)
            arguments = getattr(function, "arguments", None)
        if not isinstance(tool_name, str):
            continue
        if tool_name not in allowed_tools:
            continue
        if isinstance(arguments, dict):
            payload = arguments
        elif tool_name in {"list_books", "find_duplicates"}:
            payload = {}
        else:
            logger.debug(
                "Skipping tool call with non-dict arguments tool=%s arg_type=%s",
                tool_name,
                type(arguments).__name__,
            )
            continue

        execution = tools.dispatch_tool(tool_name, payload, user_id=user_id)
        tool_logs.append(tools.tool_execution_log(execution))
        tool_books.extend(execution.books)
        tool_messages.append(
            {"role": "assistant", "content": tools.tool_execution_summary(execution)}
        )

    return tool_logs, tool_messages, tool_books


def run_assistant_turn(
    conversations_dir: Path,
    ttl_seconds: int,
    *,
    message: str | None,
    image_paths: Iterable[Path],
    conversation_id: str | None = None,
    user_id: int,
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

    list_books_cache = _latest_list_books_cache(state.tool_logs)
    llm_messages = [{"role": "system", "content": _load_system_prompt()}]
    if list_books_cache:
        llm_messages.append(
            {"role": "system", "content": _list_books_guard_prompt(list_books_cache)}
        )
    llm_messages.extend(previous_messages)
    llm_messages.append({"role": "user", "content": user_prompt})

    assistant_reply = ""
    tool_calls: list[object] = []
    iterations = 0
    tool_definitions = tools.tool_definitions(allowed_tools)
    tool_loop_exhausted = False
    last_tool_name: str | None = None
    while True:
        try:
            response = _call_assistant_llm(
                llm_messages,
                tool_definitions=tool_definitions,
            )
            assistant_message = response.choices[0].message
            content = assistant_message.content
            raw_tool_calls = getattr(assistant_message, "tool_calls", None)
            tool_calls = raw_tool_calls if isinstance(raw_tool_calls, list) else []
            logger.debug(
                "assistant completion model=%s tools=%s tool_calls=%s content_type=%s",
                config.get_assistant_model(),
                len(tool_definitions),
                len(tool_calls) if isinstance(tool_calls, list) else 0,
                type(content).__name__,
            )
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
            assistant_reply = _coerce_message_content(content)
        except Exception as exc:  # pragma: no cover - happy path only
            logger.exception("assistant completion failed", exc_info=exc)
            error_text = format_llm_error(exc)
            assistant_reply = _compose_error_reply(error_text)
            tool_calls = []
            break

        if not tool_calls:
            break

        tool_names: list[str] = []
        for call in tool_calls:
            if isinstance(call, dict):
                function = call.get("function")
                name = function.get("name") if isinstance(function, dict) else None
            else:
                function = getattr(call, "function", None)
                name = getattr(function, "name", None)
            if isinstance(name, str):
                tool_names.append(name)

        if tool_names and all(name == "list_books" for name in tool_names):
            if last_tool_name == "list_books":
                assistant_reply = (
                    "I already listed your books. Ask for a refresh if needed."
                )
                break

        tool_logs, tool_call_messages, tool_call_books = _dispatch_tool_calls(
            tool_calls,
            user_id=user_id,
            allowed_tools=allowed_tools,
        )
        if not tool_logs and not tool_call_messages and not tool_call_books:
            break
        if tool_logs:
            state.tool_logs.extend(tool_logs)
            new_tool_logs.extend(tool_logs)
        if tool_call_messages:
            tool_messages.extend(tool_call_messages)
            llm_messages.extend(tool_call_messages)
        if tool_call_books:
            aggregated_books.extend(tool_call_books)

        if tool_names:
            last_tool_name = tool_names[-1]

        iterations += 1
        if iterations >= MAX_TOOL_TURNS:
            tool_loop_exhausted = True
            break

    if tool_loop_exhausted:
        assistant_reply = _compose_error_reply("Tool loop limit reached")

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
