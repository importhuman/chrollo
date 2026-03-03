from __future__ import annotations

import asyncio
import json
import time
from dataclasses import dataclass
from pathlib import Path
from threading import Lock
from typing import Iterable, Literal

import httpx
from anyio import to_thread

from backend.app.schemas import Book
from backend.app.services.storage import cover_path

OPEN_LIBRARY_SEARCH_URL = "https://openlibrary.org/search.json"
DEFAULT_TIMEOUT_SECONDS = 5.0
COVER_MARKER_TTL_SECONDS = 14 * 24 * 60 * 60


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


def enrich_book(title: str | None = None, author: str | None = None) -> EnrichmentResult:
    preferred_title = _normalize_text(title)
    preferred_author = _normalize_text(author)

    if not preferred_title:
        return EnrichmentResult(title="", author=preferred_author, isbn=None, confidence=0.0)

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
    candidate_author = _normalize_text(candidate_authors[0]) if candidate_authors else preferred_author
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


def enrich_books(books: list[Book]) -> dict[str, object]:
    if not books:
        return {"books": [], "changes": "Verification skipped; no books to verify."}

    enriched_books: list[Book] = []
    isbn_updates = 0
    for book in books:
        result = enrich_book(book.title, book.author)
        enriched = book.model_copy(deep=True)
        enriched.title = result.title or book.title
        enriched.author = result.author or book.author
        enriched.isbn = result.isbn or book.isbn
        enriched_books.append(enriched)

        original_isbn = (book.isbn or "").strip()
        updated_isbn = (enriched.isbn or "").strip()
        if updated_isbn and updated_isbn != original_isbn:
            isbn_updates += 1

    if isbn_updates:
        summary = f"Verification complete — {isbn_updates} ISBN change{'s' if isbn_updates != 1 else ''} detected."
    else:
        summary = "Verification complete — no ISBN changes detected."

    return {"books": enriched_books, "changes": summary}


async def fetch_cover(isbn: str, covers_dir: str) -> str | None:
    sanitized = (isbn or "").strip()
    if not sanitized:
        return None

    destination = cover_path(covers_dir, sanitized)
    if destination.exists():
        return str(destination)

    marker_path = destination.with_suffix(".error.json")
    if marker_path.exists() and await _marker_recent(marker_path):
        return None

    url = f"https://covers.openlibrary.org/b/isbn/{sanitized}-L.jpg?default=false"
    try:
        async with httpx.AsyncClient(timeout=DEFAULT_TIMEOUT_SECONDS, follow_redirects=True) as client:
            response = await client.get(url)
    except httpx.HTTPError as exc:
        response = getattr(exc, "response", None)
        status = response.status_code if response else 0
        await _write_marker(marker_path, status)
        return None
    except Exception:
        await _write_marker(marker_path, 0)
        return None

    if response.status_code == 200:
        await to_thread.run_sync(destination.write_bytes, response.content)
        await _delete_marker(marker_path)
        return str(destination)

    await _write_marker(marker_path, response.status_code)
    return None


def run_fetch_cover_sync(isbn: str, covers_dir: str) -> None:
    asyncio.run(fetch_cover(isbn, covers_dir))


async def _marker_recent(marker_path: Path) -> bool:
    try:
        text = await to_thread.run_sync(marker_path.read_text)
        payload = json.loads(text)
    except OSError, ValueError:
        return False

    timestamp = payload.get("timestamp")
    if not isinstance(timestamp, (int, float)):
        return False

    return 0 <= time.time() - float(timestamp) < COVER_MARKER_TTL_SECONDS


async def _write_marker(marker_path: Path, status: int) -> None:
    payload = {"timestamp": time.time(), "status": status}
    await to_thread.run_sync(marker_path.write_text, json.dumps(payload))


async def _delete_marker(marker_path: Path) -> None:
    await to_thread.run_sync(lambda: marker_path.unlink(missing_ok=True))


@dataclass(frozen=True)
class VerificationRecord:
    status: Literal["pending", "complete", "failed"]
    summary: str | None
    books: list[Book]


_VERIFICATION_STORE: dict[str, VerificationRecord] = {}
_VERIFICATION_LOCK = Lock()


def mark_verification_pending(key: str) -> None:
    with _VERIFICATION_LOCK:
        _VERIFICATION_STORE[key] = VerificationRecord(status="pending", summary=None, books=[])


def mark_verification_complete(key: str, books: list[Book], summary: str | None) -> None:
    copied_books = [book.model_copy(deep=True) for book in books]
    with _VERIFICATION_LOCK:
        _VERIFICATION_STORE[key] = VerificationRecord(
            status="complete",
            summary=summary,
            books=copied_books,
        )


def mark_verification_failed(key: str, summary: str | None) -> None:
    with _VERIFICATION_LOCK:
        _VERIFICATION_STORE[key] = VerificationRecord(status="failed", summary=summary, books=[])


def get_verification_record(key: str) -> VerificationRecord | None:
    with _VERIFICATION_LOCK:
        return _VERIFICATION_STORE.get(key)


def clear_verification_record(key: str) -> None:
    with _VERIFICATION_LOCK:
        _VERIFICATION_STORE.pop(key, None)
