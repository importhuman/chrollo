from pydantic import BaseModel


class Book(BaseModel):
    title: str
    author: str


class DetectionResult(BaseModel):
    books: list[Book]


class DraftResponse(BaseModel):
    draft_id: str
    books: list[Book]


class PersistDraftRequest(BaseModel):
    books: list[Book]


class PersistDraftResponse(BaseModel):
    detection_id: int
