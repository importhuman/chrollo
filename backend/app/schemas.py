from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class Book(BaseModel):
    id: int | None = None
    title: str
    author: str
    isbn: str | None = None
    notes: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class DetectionResult(BaseModel):
    books: list[Book]


class DraftResponse(BaseModel):
    draft_id: str
    books: list[Book]


class PersistDraftRequest(BaseModel):
    books: list[Book]


class PersistDraftResponse(BaseModel):
    detection_id: int


class AssistantToolLog(BaseModel):
    tool: str
    image: str | None
    books: list[Book]
    raw_response: str


class AssistantResponse(BaseModel):
    conversation_id: str
    draft_id: str
    expires_at: datetime
    messages: list[dict[str, str]] = Field(default_factory=list)
    books: list[Book] = Field(default_factory=list)
    tool_logs: list[AssistantToolLog] = Field(default_factory=list)
