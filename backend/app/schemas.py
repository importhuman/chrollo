from pydantic import BaseModel
from typing import List


class Book(BaseModel):
    title: str
    author: str


class DetectionResult(BaseModel):
    books: List[Book]
