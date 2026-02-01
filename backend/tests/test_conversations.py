from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from backend.app.services.conversations import (
    ConversationExpiredError,
    ConversationNotFoundError,
    cleanup_expired_conversations,
    create_conversation,
    load_conversation,
)


def test_create_and_load_conversation_refreshes_ttl(tmp_path: Path) -> None:
    conversations_dir = tmp_path / "conversations"
    now = datetime(2025, 1, 1, tzinfo=timezone.utc)
    state = create_conversation(conversations_dir, ttl_seconds=60, now=now)

    later = now + timedelta(seconds=30)
    refreshed = load_conversation(
        conversations_dir,
        state.conversation_id,
        ttl_seconds=60,
        now=later,
    )

    assert refreshed.conversation_id == state.conversation_id
    assert refreshed.expires_at > state.expires_at
    assert (conversations_dir / f"{state.conversation_id}.json").exists()


def test_load_rejects_missing_or_expired(tmp_path: Path) -> None:
    conversations_dir = tmp_path / "conversations"
    now = datetime(2025, 1, 1, tzinfo=timezone.utc)
    state = create_conversation(conversations_dir, ttl_seconds=1, now=now)

    expired_time = state.expires_at + timedelta(seconds=10)
    with pytest.raises(ConversationExpiredError):
        load_conversation(
            conversations_dir,
            state.conversation_id,
            ttl_seconds=1,
            now=expired_time,
        )

    assert not (conversations_dir / f"{state.conversation_id}.json").exists()

    with pytest.raises(ConversationNotFoundError):
        load_conversation(
            conversations_dir,
            "missing-id",
            ttl_seconds=60,
        )


def test_cleanup_removes_expired_state(tmp_path: Path) -> None:
    conversations_dir = tmp_path / "conversations"
    now = datetime(2025, 1, 1, tzinfo=timezone.utc)
    state = create_conversation(conversations_dir, ttl_seconds=1, now=now)

    cleanup = cleanup_expired_conversations(
        conversations_dir,
        now=state.expires_at + timedelta(seconds=1),
    )

    assert cleanup == [state.conversation_id]
    assert not (conversations_dir / f"{state.conversation_id}.json").exists()
