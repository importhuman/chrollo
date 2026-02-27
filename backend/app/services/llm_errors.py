from __future__ import annotations

import json
from http import HTTPStatus
from typing import Any

import httpx


def format_llm_error(error: Exception) -> str:
    """Return a short, user-friendly description of any LLM-related failure."""

    status_code: int | None = getattr(error, "status_code", None)
    message: str | None = getattr(error, "message", None) or str(error)
    payload = _extract_payload(getattr(error, "response", None))

    status_text = _format_status(status_code)
    payload_status, payload_message = _extract_from_payload(payload)

    if payload_message:
        message = payload_message
    if not status_code and payload_status:
        try:
            status_code = int(payload_status)
        except TypeError, ValueError:
            status_text = payload_status

    if status_code and not status_text:
        status_text = _format_status(status_code)

    summary = f"{status_text}: {message}" if status_text else message
    return summary.strip()


def _extract_payload(response: Any) -> Any:
    if isinstance(response, httpx.Response):
        try:
            return response.json()
        except ValueError:
            text = response.text
            if text:
                try:
                    return json.loads(text)
                except ValueError:
                    return text
    if isinstance(response, dict):
        return response
    if isinstance(response, str):
        try:
            return json.loads(response)
        except ValueError:
            return response
    return None


def _format_status(status_code: int | None) -> str | None:
    if status_code is None:
        return None
    try:
        phrase = HTTPStatus(status_code).phrase
    except ValueError:
        return str(status_code)
    return f"{status_code} {phrase}" if phrase else str(status_code)


def _extract_from_payload(payload: Any) -> tuple[Any, str | None]:
    if not isinstance(payload, dict):
        return None, None

    candidate = payload.get("error") or payload
    if not isinstance(candidate, dict):
        return None, None

    message = candidate.get("message")
    status = candidate.get("status") or candidate.get("code")
    return status, message
