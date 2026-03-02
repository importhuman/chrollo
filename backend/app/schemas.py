from datetime import datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field


class BookMetadata(BaseModel):
    reading_status: str | None = None
    tags: list[str] = Field(default_factory=list)
    genres: list[str] = Field(default_factory=list)


class Book(BaseModel):
    id: int | None = None
    title: str
    author: str | None = None
    isbn: str | None = None
    notes: str | None = None
    metadata: BookMetadata = Field(default_factory=BookMetadata)


class DetectionResult(BaseModel):
    books: list[Book]


class DraftResponse(BaseModel):
    draft_id: str
    books: list[Book]


class PersistDraftRequest(BaseModel):
    books: list[Book]


class PersistDraftResponse(BaseModel):
    detection_id: int


class DraftVerificationResponse(BaseModel):
    status: Literal["pending", "complete", "failed"]
    summary: str | None = None
    books: list[Book] = Field(default_factory=list)


class DraftVerificationRequest(BaseModel):
    conversation_id: str


class AssistantToolLog(BaseModel):
    tool: str
    image: str | None
    books: list[Book]
    raw_response: str


class AssistantAttachment(BaseModel):
    url: str
    filename: str
    content_type: str | None = None


class AssistantMessage(BaseModel):
    role: str
    content: str
    attachments: list[AssistantAttachment] = Field(default_factory=list)


class AssistantResponse(BaseModel):
    conversation_id: str
    draft_id: str
    expires_at: datetime
    messages: list[AssistantMessage] = Field(default_factory=list)
    books: list[Book] = Field(default_factory=list)
    tool_logs: list[AssistantToolLog] = Field(default_factory=list)


class SignupRequest(BaseModel):
    email: EmailStr
    password: str


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class VerifyRequest(BaseModel):
    token: str


class PasswordResetRequest(BaseModel):
    email: EmailStr


class PasswordResetConfirmRequest(BaseModel):
    token: str
    password: str
    confirm_password: str


class PasswordChangeRequest(BaseModel):
    current_password: str
    new_password: str
    confirm_password: str


class RevokeSessionRequest(BaseModel):
    revoke_token: str


class AuthStatusResponse(BaseModel):
    status: Literal[
        "pending_verification",
        "authenticated",
        "verified",
        "check_email",
        "invalid_credentials",
        "max_sessions",
    ]
    message: str | None = None
    verification_token: str | None = None
    verification_url: str | None = None
    reset_token: str | None = None
    reset_url: str | None = None
    revoke_token: str | None = None


class ConfigResponse(BaseModel):
    auth_mode: Literal["disabled", "enabled"]
    auth_verification_required: bool


class MetadataVocabularyEntry(BaseModel):
    defaults: list[str]
    custom: list[str]


class MetadataVocabularyResponse(BaseModel):
    reading_statuses: MetadataVocabularyEntry
    genres: MetadataVocabularyEntry


class UpdateBookRequest(BaseModel):
    title: str
    author: str | None = None
    isbn: str | None = None
    notes: str | None = None
    reading_status: str | None = None
    tags: list[str] = []
    genres: list[str] = []


class BulkMetadataRequest(BaseModel):
    book_ids: list[int]
    add_tags: list[str] = []
    remove_tags: list[str] = []
    add_genres: list[str] = []
    remove_genres: list[str] = []
    set_status: str | None = None


class BulkDeleteRequest(BaseModel):
    ids: list[int]


class CreateBookRequest(BaseModel):
    title: str
    author: str | None = None
    isbn: str | None = None
    notes: str | None = None
    reading_status: str | None = None
    tags: list[str] = []
    genres: list[str] = []
