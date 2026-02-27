import json
import sqlite3
from dataclasses import dataclass
from typing import Iterable

from backend.app import database

DEFAULT_READING_STATUSES = [
    "reading",
    "to read",
    "read",
    "abandoned",
]

DEFAULT_GENRES = [
    "fiction",
    "non-fiction",
    "science fiction",
    "fantasy",
    "adventure",
    "mystery",
    "thriller",
    "romance",
    "historical",
    "biography",
    "self-help",
    "business",
    "philosophy",
    "poetry",
    "young adult",
    "children",
    "graphic novel",
    "essay",
    "memoir",
    "horror",
    "classic",
]


@dataclass(frozen=True)
class MetadataVocabularyEntry:
    defaults: list[str]
    custom: list[str]


def _coerce_string(value: object | None) -> str | None:
    if not isinstance(value, str):
        return None
    cleaned = value.strip()
    return cleaned or None


def _coerce_string_list(value: object | None) -> list[str]:
    if isinstance(value, str) or not isinstance(value, Iterable):
        return []
    normalized: list[str] = []
    seen: set[str] = set()
    for item in value:
        if not isinstance(item, str):
            continue
        trimmed = item.strip()
        if not trimmed:
            continue
        key = trimmed.lower()
        if key in seen:
            continue
        seen.add(key)
        normalized.append(trimmed)
    return normalized


def sanitize_metadata(raw: dict[str, object | None] | None) -> dict[str, object]:
    payload = raw or {}
    return {
        "reading_status": _coerce_string(payload.get("reading_status")),
        "tags": _coerce_string_list(payload.get("tags")),
        "genres": _coerce_string_list(payload.get("genres")),
    }


def parse_metadata(value: str | None) -> dict[str, object]:
    if not value:
        return sanitize_metadata(None)
    try:
        decoded = json.loads(value)
    except json.JSONDecodeError:
        return sanitize_metadata(None)
    return sanitize_metadata(decoded if isinstance(decoded, dict) else None)


def _dedupe(values: list[str], *, exclude: set[str]) -> list[str]:
    seen: set[str] = set()
    unique: list[str] = []
    for value in values:
        normalized = value.lower()
        if normalized in seen or normalized in exclude:
            continue
        seen.add(normalized)
        unique.append(value)
    return unique


def _collect_metadata_from_row(
    value: str | None,
) -> tuple[str | None, list[str], list[str]]:
    parsed = parse_metadata(value)
    reading_status = parsed.get("reading_status")
    tags = parsed.get("tags")
    genres = parsed.get("genres")
    return (
        reading_status if isinstance(reading_status, str) else None,
        tags if isinstance(tags, list) else [],
        genres if isinstance(genres, list) else [],
    )


def get_user_metadata_vocabulary(conn: sqlite3.Connection, *, user_id: int) -> dict[str, list[str]]:
    metadata_rows = database.list_book_metadata_by_user(conn, user_id=user_id)
    reading_statuses: list[str] = []
    genres: list[str] = []
    for metadata_value in metadata_rows:
        reading_status, _, row_genres = _collect_metadata_from_row(metadata_value)
        if reading_status:
            reading_statuses.append(reading_status)
        genres.extend(row_genres)
    defaults_statuses = {value.lower() for value in DEFAULT_READING_STATUSES}
    defaults_genres = {value.lower() for value in DEFAULT_GENRES}
    custom_statuses = _dedupe(reading_statuses, exclude=defaults_statuses)
    custom_genres = _dedupe(genres, exclude=defaults_genres)
    return {
        "reading_statuses": custom_statuses,
        "genres": custom_genres,
    }


def metadata_json(value: dict[str, object]) -> str:
    return json.dumps(value, ensure_ascii=False)
