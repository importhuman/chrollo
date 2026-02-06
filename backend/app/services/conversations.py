"""Helpers for managing assistant conversations and TTL persistence."""

from __future__ import annotations

import json
import uuid
from dataclasses import asdict, dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any


class ConversationError(Exception):
    pass


class ConversationNotFoundError(ConversationError):
    def __init__(self, conversation_id: str) -> None:
        super().__init__(f"Conversation {conversation_id} not found")
        self.conversation_id = conversation_id


class ConversationExpiredError(ConversationError):
    def __init__(self, conversation_id: str) -> None:
        super().__init__(f"Conversation {conversation_id} has expired")
        self.conversation_id = conversation_id


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _conversation_file(conversations_dir: Path, conversation_id: str) -> Path:
    return conversations_dir / f"{conversation_id}.json"


@dataclass
class ConversationState:
    conversation_id: str
    created_at: datetime
    expires_at: datetime
    messages: list[dict[str, Any]] = field(default_factory=list)
    tool_logs: list[dict[str, Any]] = field(default_factory=list)
    latest_message: str = ""

    def to_dict(self) -> dict[str, Any]:
        result = asdict(self)
        result["created_at"] = self.created_at.isoformat()
        result["expires_at"] = self.expires_at.isoformat()
        return result

    @classmethod
    def from_dict(cls, payload: dict[str, Any]) -> ConversationState:
        return cls(
            conversation_id=payload["conversation_id"],
            created_at=datetime.fromisoformat(payload["created_at"]),
            expires_at=datetime.fromisoformat(payload["expires_at"]),
            messages=payload.get("messages", []),
            tool_logs=payload.get("tool_logs", []),
            latest_message=payload.get("latest_message", ""),
        )


def _write_state(
    conversations_dir: Path, state: ConversationState
) -> ConversationState:
    conversations_dir.mkdir(parents=True, exist_ok=True)
    target = _conversation_file(conversations_dir, state.conversation_id)
    target.write_text(json.dumps(state.to_dict()), encoding="utf-8")
    return state


def persist_conversation(
    conversations_dir: Path, state: ConversationState
) -> ConversationState:
    return _write_state(conversations_dir, state)


def _read_state(path: Path) -> ConversationState:
    payload = json.loads(path.read_text(encoding="utf-8"))
    return ConversationState.from_dict(payload)


def create_conversation(
    conversations_dir: Path,
    ttl_seconds: int,
    *,
    now: datetime | None = None,
) -> ConversationState:
    now = now or _now()
    state = ConversationState(
        conversation_id=uuid.uuid4().hex,
        created_at=now,
        expires_at=now + timedelta(seconds=ttl_seconds),
    )
    return _write_state(conversations_dir, state)


def load_conversation(
    conversations_dir: Path,
    conversation_id: str,
    ttl_seconds: int,
    *,
    refresh: bool = True,
    now: datetime | None = None,
) -> ConversationState:
    now = now or _now()
    path = _conversation_file(conversations_dir, conversation_id)
    if not path.exists():
        raise ConversationNotFoundError(conversation_id)

    state = _read_state(path)
    if state.expires_at <= now:
        path.unlink(missing_ok=True)
        raise ConversationExpiredError(conversation_id)

    if refresh:
        state = ConversationState(
            conversation_id=state.conversation_id,
            created_at=state.created_at,
            expires_at=now + timedelta(seconds=ttl_seconds),
            messages=state.messages,
            tool_logs=state.tool_logs,
            latest_message=state.latest_message,
        )
        _write_state(conversations_dir, state)

    return state


def refresh_conversation(
    conversations_dir: Path,
    conversation_id: str,
    ttl_seconds: int,
    *,
    now: datetime | None = None,
) -> ConversationState:
    return load_conversation(
        conversations_dir,
        conversation_id,
        ttl_seconds,
        refresh=True,
        now=now,
    )


def delete_conversation(conversations_dir: Path, conversation_id: str) -> None:
    _conversation_file(conversations_dir, conversation_id).unlink(missing_ok=True)


def cleanup_expired_conversations(
    conversations_dir: Path,
    *,
    now: datetime | None = None,
) -> list[str]:
    now = now or _now()
    removed: list[str] = []
    if not conversations_dir.exists():
        return removed

    for path in conversations_dir.glob("*.json"):
        try:
            state = _read_state(path)
        except json.JSONDecodeError, KeyError, ValueError:
            path.unlink(missing_ok=True)
            continue

        if state.expires_at <= now:
            removed.append(state.conversation_id)
            path.unlink(missing_ok=True)

    return removed


def list_conversations(
    conversations_dir: Path,
    *,
    now: datetime | None = None,
) -> list[dict[str, str]]:
    now = now or _now()
    summaries: list[dict[str, str]] = []
    if not conversations_dir.exists():
        return summaries

    for path in conversations_dir.glob("*.json"):
        try:
            state = _read_state(path)
        except (json.JSONDecodeError, KeyError, ValueError):
            path.unlink(missing_ok=True)
            continue

        if state.expires_at <= now:
            path.unlink(missing_ok=True)
            continue

        summaries.append(
            {
                "id": state.conversation_id,
                "last_active": datetime.fromtimestamp(
                    path.stat().st_mtime, tz=timezone.utc
                ).isoformat(),
            }
        )

    summaries.sort(key=lambda item: item["last_active"], reverse=True)
    return summaries
