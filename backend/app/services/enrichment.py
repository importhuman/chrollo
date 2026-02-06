from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable

import httpx

OPEN_LIBRARY_SEARCH_URL = "https://openlibrary.org/search.json"
DEFAULT_TIMEOUT_SECONDS = 5.0


@dataclass(frozen=True)
class EnrichmentResult:
    title: str
    author: str
    isbn: str | None
    confidence: float
    source: str = "openlibrary"


def _pick_isbn(isbns: Iterable[str]) -> str | None:
    # Prefer ISBN-13 when available because it is the modern canonical format.
    # Fall back to ISBN-10 for older records where 13-digit values are absent.
    for raw in isbns:
        normalized = raw.replace("-", "").strip()
        if len(normalized) == 13:
            return normalized
    for raw in isbns:
        normalized = raw.replace("-", "").strip()
        if len(normalized) == 10:
            return normalized
    return None


def _normalize_text(value: str | None) -> str:
    return value.strip() if value else ""


def _match_score(preferred: str | None, candidate: str) -> float:
    if not preferred:
        return 0.0
    if preferred.strip().lower() == candidate.strip().lower():
        return 0.2
    if preferred.strip().lower() in candidate.strip().lower():
        return 0.1
    return 0.0


def enrich_book(
    title: str | None = None, author: str | None = None
) -> EnrichmentResult:
    preferred_title = _normalize_text(title)
    preferred_author = _normalize_text(author)

    if not preferred_title:
        return EnrichmentResult(
            title="", author=preferred_author, isbn=None, confidence=0.0
        )

    query_parts: list[str] = []
    if preferred_title:
        query_parts.append(f"title:{preferred_title}")
    if preferred_author:
        query_parts.append(f"author:{preferred_author}")

    try:
        response = httpx.get(
            OPEN_LIBRARY_SEARCH_URL,
            params={
                "q": " ".join(query_parts),
                "limit": 1,
                "fields": "title,author_name,isbn",
            },
            timeout=DEFAULT_TIMEOUT_SECONDS,
        )
        response.raise_for_status()
        payload = response.json()
        docs = payload.get("docs", [])
    except httpx.HTTPError:
        return EnrichmentResult(
            title=preferred_title,
            author=preferred_author,
            isbn=None,
            confidence=0.0,
        )

    if not docs:
        return EnrichmentResult(
            title=preferred_title,
            author=preferred_author,
            isbn=None,
            confidence=0.0,
        )

    doc = docs[0]
    candidate_title = _normalize_text(doc.get("title")) or preferred_title
    candidate_authors = doc.get("author_name") or []
    candidate_author = (
        _normalize_text(candidate_authors[0]) if candidate_authors else preferred_author
    )
    isbn = _pick_isbn(doc.get("isbn", []))

    confidence = 0.5
    confidence += _match_score(preferred_title, candidate_title)
    confidence += _match_score(preferred_author, candidate_author)

    return EnrichmentResult(
        title=candidate_title or preferred_title,
        author=candidate_author or preferred_author,
        isbn=isbn,
        confidence=confidence,
    )
