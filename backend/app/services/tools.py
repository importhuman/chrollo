from __future__ import annotations

import json
import sqlite3
from dataclasses import dataclass
from typing import Callable

from backend.app import config
from backend.app.database import connect, insert_detection, insert_image, list_books
from backend.app.schemas import Book
from backend.app.services import metadata as metadata_service


@dataclass(frozen=True)
class ToolExecution:
    tool: str
    books: list[Book]
    payload: dict[str, object]


def tool_definitions(allowed_tools: set[str]) -> list[dict[str, object]]:
    definitions: list[dict[str, object]] = []
    registry = _tool_definition_registry()
    for name in registry:
        if name not in allowed_tools:
            continue
        definitions.append(registry[name])
    return definitions


def tool_execution_log(execution: ToolExecution) -> dict[str, object]:
    return {
        "tool": execution.tool,
        "image": None,
        "books": [book.model_dump() for book in execution.books],
        "raw_response": json.dumps(execution.payload),
    }


def tool_execution_summary(execution: ToolExecution) -> str:
    if execution.tool == "add_books":
        return f"add_books created {len(execution.books)} book(s)."
    if execution.tool == "update_books":
        return f"update_books updated {len(execution.books)} book(s)."
    if execution.tool == "delete_books":
        return f"delete_books removed {len(execution.books)} book(s)."
    if execution.tool == "list_books":
        return f"list_books returned {len(execution.books)} book(s)."
    if execution.tool == "find_duplicates":
        count = len(execution.payload.get("duplicates", []))
        return f"find_duplicates found {count} duplicate group(s)."
    return f"{execution.tool} completed."


def tool_execution_result(execution: ToolExecution) -> str:
    return json.dumps(
        {
            "tool": execution.tool,
            "books": [book.model_dump() for book in execution.books],
            "payload": execution.payload,
        }
    )


def _tool_definition_registry() -> dict[str, dict[str, object]]:
    return {
        "add_books": {
            "type": "function",
            "function": {
                "name": "add_books",
                "description": "Add multiple books to the library.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "books": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "properties": {
                                    "title": {"type": "string"},
                                    "author": {"type": "string"},
                                    "isbn": {"type": "string"},
                                    "notes": {"type": "string"},
                                    "metadata": {
                                        "type": "object",
                                        "properties": {
                                            "reading_status": {"type": "string"},
                                            "tags": {
                                                "type": "array",
                                                "items": {"type": "string"},
                                            },
                                            "genres": {
                                                "type": "array",
                                                "items": {"type": "string"},
                                            },
                                        },
                                    },
                                },
                                "required": ["title"],
                            },
                        }
                    },
                    "required": ["books"],
                },
            },
        },
        "update_books": {
            "type": "function",
            "function": {
                "name": "update_books",
                "description": "Update multiple books by id.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "books": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "properties": {
                                    "id": {"type": "integer"},
                                    "title": {"type": "string"},
                                    "author": {"type": "string"},
                                    "isbn": {"type": "string"},
                                    "notes": {"type": "string"},
                                    "metadata": {
                                        "type": "object",
                                        "properties": {
                                            "reading_status": {"type": "string"},
                                            "tags": {
                                                "type": "array",
                                                "items": {"type": "string"},
                                            },
                                            "genres": {
                                                "type": "array",
                                                "items": {"type": "string"},
                                            },
                                        },
                                    },
                                },
                                "required": ["id"],
                            },
                        }
                    },
                    "required": ["books"],
                },
            },
        },
        "delete_books": {
            "type": "function",
            "function": {
                "name": "delete_books",
                "description": "Delete multiple books by id.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "ids": {
                            "type": "array",
                            "items": {"type": "string"},
                        }
                    },
                    "required": ["ids"],
                },
            },
        },
        "list_books": {
            "type": "function",
            "function": {
                "name": "list_books",
                "description": "List all saved books for the user.",
                "parameters": {"type": "object", "properties": {}},
            },
        },
        "find_duplicates": {
            "type": "function",
            "function": {
                "name": "find_duplicates",
                "description": "Find duplicate books by ISBN or title/author.",
                "parameters": {"type": "object", "properties": {}},
            },
        },
    }


def dispatch_tool(
    tool: str, payload: dict[str, object], *, user_id: int
) -> ToolExecution:
    registry = _tool_registry()
    handler = registry.get(tool)
    if not handler:
        return ToolExecution(tool=tool, books=[], payload={"status": "unknown_tool"})
    return handler(payload, user_id=user_id)


def _tool_registry() -> dict[str, Callable[[dict[str, object], int], ToolExecution]]:
    return {
        "add_books": _add_books,
        "update_books": _update_books,
        "delete_books": _delete_books,
        "list_books": _list_books,
        "find_duplicates": _find_duplicates,
    }


def _row_to_book(row: sqlite3.Row) -> Book:
    payload = dict(row)
    metadata = metadata_service.parse_metadata(payload.get("metadata"))
    payload["metadata"] = metadata
    return Book(**payload)


def _create_manual_detection(conn: sqlite3.Connection, *, user_id: int) -> int:
    image_id = insert_image(conn, "assistant://manual", user_id=user_id)
    return insert_detection(conn, image_id, "assistant", "{}", user_id=user_id)


def _metadata_json(payload: dict[str, object]) -> str:
    sanitized = metadata_service.sanitize_metadata(payload)
    return metadata_service.metadata_json(sanitized)


def _normalize_title(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    cleaned = value.strip()
    return cleaned or None


def _validate_update_title(payload: dict[str, object]) -> bool:
    if "title" not in payload:
        return True
    value = payload.get("title")
    if value is None:
        return True
    return _normalize_title(value) is not None


def _add_books(payload: dict[str, object], user_id: int) -> ToolExecution:
    raw_books = payload.get("books")
    if not isinstance(raw_books, list) or not raw_books:
        return ToolExecution(tool="add_books", books=[], payload={"status": "invalid"})

    books_to_insert: list[Book] = []
    for entry in raw_books:
        if not isinstance(entry, dict):
            return ToolExecution(
                tool="add_books", books=[], payload={"status": "invalid"}
            )
        title = _normalize_title(entry.get("title"))
        if title is None:
            return ToolExecution(
                tool="add_books", books=[], payload={"status": "invalid"}
            )
        author = entry.get("author") if isinstance(entry.get("author"), str) else None
        isbn = entry.get("isbn") if isinstance(entry.get("isbn"), str) else None
        notes = entry.get("notes") if isinstance(entry.get("notes"), str) else None
        metadata_payload = entry.get("metadata")
        metadata = metadata_payload if isinstance(metadata_payload, dict) else {}
        books_to_insert.append(
            Book(
                title=title,
                author=author,
                isbn=isbn,
                notes=notes,
                metadata=metadata,
            )
        )

    db_path = config.get_db_path()
    with connect(db_path) as conn:
        detection_id = _create_manual_detection(conn, user_id=user_id)
        from backend.app.database import insert_books

        insert_books(conn, detection_id, books_to_insert, user_id=user_id)
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            (
                "SELECT id, title, author, isbn, notes, metadata "
                "FROM books WHERE detection_id = ? ORDER BY id"
            ),
            (detection_id,),
        ).fetchall()

    books = [_row_to_book(row) for row in rows]
    return ToolExecution(
        tool="add_books",
        books=books,
        payload={"status": "created", "count": len(books)},
    )


def _update_books(payload: dict[str, object], user_id: int) -> ToolExecution:
    raw_books = payload.get("books")
    if not isinstance(raw_books, list) or not raw_books:
        return ToolExecution(
            tool="update_books", books=[], payload={"status": "invalid"}
        )

    for entry in raw_books:
        if not isinstance(entry, dict):
            return ToolExecution(
                tool="update_books", books=[], payload={"status": "invalid"}
            )
        if not _validate_update_title(entry):
            return ToolExecution(
                tool="update_books", books=[], payload={"status": "invalid"}
            )

    db_path = config.get_db_path()
    updated_books: list[Book] = []
    with connect(db_path) as conn:
        conn.row_factory = sqlite3.Row
        for entry in raw_books:
            book_id = entry.get("id")
            if not isinstance(book_id, int):
                continue

            row = conn.execute(
                (
                    "SELECT id, title, author, isbn, notes, metadata "
                    "FROM books WHERE id = ? AND user_id = ?"
                ),
                (book_id, user_id),
            ).fetchone()
            if not row:
                continue

            current_metadata = metadata_service.parse_metadata(row["metadata"])
            title = row["title"]
            author = row["author"]
            isbn = row["isbn"]
            notes = row["notes"]

            if "title" in entry and entry.get("title") is not None:
                normalized = _normalize_title(entry.get("title"))
                if normalized is not None:
                    title = normalized
            if "author" in entry:
                if entry.get("author") is None:
                    author = ""
                elif isinstance(entry.get("author"), str):
                    author = entry["author"]
            if "isbn" in entry:
                if entry.get("isbn") is None:
                    isbn = None
                elif isinstance(entry.get("isbn"), str):
                    isbn = entry["isbn"]
            if "notes" in entry and entry.get("notes") is not None:
                if isinstance(entry.get("notes"), str):
                    notes = entry["notes"]

            metadata_payload = entry.get("metadata")
            if isinstance(metadata_payload, dict):
                if "reading_status" in metadata_payload:
                    value = metadata_payload.get("reading_status")
                    if value is not None:
                        sanitized = metadata_service.sanitize_metadata(
                            {"reading_status": value}
                        )
                        current_metadata["reading_status"] = sanitized["reading_status"]
                if "tags" in metadata_payload:
                    value = metadata_payload.get("tags")
                    if value is not None:
                        sanitized = metadata_service.sanitize_metadata({"tags": value})
                        current_metadata["tags"] = sanitized["tags"]
                if "genres" in metadata_payload:
                    value = metadata_payload.get("genres")
                    if value is not None:
                        sanitized = metadata_service.sanitize_metadata(
                            {"genres": value}
                        )
                        current_metadata["genres"] = sanitized["genres"]

            metadata_json = metadata_service.metadata_json(
                metadata_service.sanitize_metadata(current_metadata)
            )
            conn.execute(
                (
                    "UPDATE books SET title = ?, author = ?, isbn = ?, notes = ?, "
                    "metadata = ? WHERE id = ? AND user_id = ?"
                ),
                (title, author, isbn, notes, metadata_json, book_id, user_id),
            )
            updated = conn.execute(
                (
                    "SELECT id, title, author, isbn, notes, metadata "
                    "FROM books WHERE id = ?"
                ),
                (book_id,),
            ).fetchone()
            if updated:
                updated_books.append(_row_to_book(updated))

    return ToolExecution(
        tool="update_books",
        books=updated_books,
        payload={"status": "updated", "count": len(updated_books)},
    )


def _delete_books(payload: dict[str, object], user_id: int) -> ToolExecution:
    ids = payload.get("ids")
    if not isinstance(ids, list) or not ids:
        return ToolExecution(
            tool="delete_books", books=[], payload={"status": "invalid"}
        )

    valid_ids = []
    for book_id in ids:
        try:
            valid_ids.append(int(book_id))
        except ValueError, TypeError:
            pass

    if not valid_ids:
        return ToolExecution(
            tool="delete_books", books=[], payload={"status": "invalid_ids"}
        )

    db_path = config.get_db_path()
    with connect(db_path) as conn:
        conn.row_factory = sqlite3.Row
        placeholders = ", ".join(["?"] * len(valid_ids))
        rows = conn.execute(
            (
                "SELECT id, title, author, isbn, notes, metadata "
                f"FROM books WHERE id IN ({placeholders}) AND user_id = ?"
            ),
            (*valid_ids, user_id),
        ).fetchall()
        if rows:
            conn.execute(
                f"DELETE FROM books WHERE id IN ({placeholders}) AND user_id = ?",
                (*valid_ids, user_id),
            )

    books = [_row_to_book(row) for row in rows]
    return ToolExecution(
        tool="delete_books",
        books=books,
        payload={"status": "deleted", "count": len(books)},
    )


def _list_books(payload: dict[str, object], user_id: int) -> ToolExecution:
    db_path = config.get_db_path()
    with connect(db_path) as conn:
        rows = list_books(conn, user_id=user_id)
    books = [_row_to_book(row) for row in rows]
    return ToolExecution(tool="list_books", books=books, payload={"count": len(books)})


def _find_duplicates(payload: dict[str, object], user_id: int) -> ToolExecution:
    db_path = config.get_db_path()
    with connect(db_path) as conn:
        rows = list_books(conn, user_id=user_id)
    books = [_row_to_book(row) for row in rows]

    isbn_groups: dict[str, list[int]] = {}
    title_author_groups: dict[str, list[int]] = {}
    for book in books:
        if book.isbn:
            key = book.isbn.strip()
            if key:
                isbn_groups.setdefault(key, []).append(book.id or 0)
        title_key = (
            f"{book.title.strip().lower()}|{(book.author or '').strip().lower()}"
        )
        title_author_groups.setdefault(title_key, []).append(book.id or 0)

    duplicates: list[dict[str, object]] = []
    duplicate_ids: set[int] = set()
    for key, ids in isbn_groups.items():
        if len(ids) > 1:
            duplicates.append({"reason": "isbn", "key": key, "book_ids": ids})
            duplicate_ids.update(ids)
    for key, ids in title_author_groups.items():
        if len(ids) > 1:
            duplicates.append({"reason": "title_author", "key": key, "book_ids": ids})
            duplicate_ids.update(ids)

    duplicate_books = [book for book in books if (book.id or 0) in duplicate_ids]
    return ToolExecution(
        tool="find_duplicates",
        books=duplicate_books,
        payload={"duplicates": duplicates},
    )
