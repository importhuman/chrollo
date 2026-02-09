"""Unit tests for backend.app.services.metadata — sanitization, parsing, vocabulary."""

import json
import sqlite3
from contextlib import closing
from pathlib import Path

from backend.app.services.metadata import (
    DEFAULT_GENRES,
    DEFAULT_READING_STATUSES,
    get_user_metadata_vocabulary,
    metadata_json,
    parse_metadata,
    sanitize_metadata,
)

# --- sanitize_metadata ---


class TestSanitizeMetadata:
    def test_strips_unknown_keys(self):
        result = sanitize_metadata(
            {"reading_status": "reading", "extra": "drop", "foo": 123}
        )
        assert set(result.keys()) == {"reading_status", "tags", "genres"}
        assert "extra" not in result
        assert "foo" not in result

    def test_preserves_valid_reading_status(self):
        result = sanitize_metadata({"reading_status": "to read"})
        assert result["reading_status"] == "to read"

    def test_allows_custom_reading_status(self):
        result = sanitize_metadata({"reading_status": "re-reading"})
        assert result["reading_status"] == "re-reading"

    def test_strips_whitespace_from_reading_status(self):
        result = sanitize_metadata({"reading_status": "  reading  "})
        assert result["reading_status"] == "reading"

    def test_reading_status_empty_string_becomes_none(self):
        result = sanitize_metadata({"reading_status": ""})
        assert result["reading_status"] is None

    def test_reading_status_whitespace_only_becomes_none(self):
        result = sanitize_metadata({"reading_status": "   "})
        assert result["reading_status"] is None

    def test_reading_status_non_string_becomes_none(self):
        result = sanitize_metadata({"reading_status": 42})
        assert result["reading_status"] is None

    def test_tags_valid_list(self):
        result = sanitize_metadata({"tags": ["fiction", "classic"]})
        assert result["tags"] == ["fiction", "classic"]

    def test_tags_deduplicates_case_insensitive(self):
        result = sanitize_metadata({"tags": ["Fiction", "fiction", "FICTION"]})
        assert result["tags"] == ["Fiction"]

    def test_tags_strips_whitespace_items(self):
        result = sanitize_metadata({"tags": [" sci-fi ", "  mystery  "]})
        assert result["tags"] == ["sci-fi", "mystery"]

    def test_tags_removes_empty_and_blank_strings(self):
        result = sanitize_metadata({"tags": ["good", "", "  ", "bad"]})
        assert result["tags"] == ["good", "bad"]

    def test_tags_removes_non_string_items(self):
        result = sanitize_metadata({"tags": ["valid", 42, None, True]})
        assert result["tags"] == ["valid"]

    def test_tags_string_value_returns_empty_list(self):
        """A bare string instead of a list should return []."""
        result = sanitize_metadata({"tags": "fiction"})
        assert result["tags"] == []

    def test_tags_non_iterable_returns_empty_list(self):
        result = sanitize_metadata({"tags": 123})
        assert result["tags"] == []

    def test_genres_valid_list(self):
        result = sanitize_metadata({"genres": ["fantasy", "horror"]})
        assert result["genres"] == ["fantasy", "horror"]

    def test_genres_deduplicates_case_insensitive(self):
        result = sanitize_metadata({"genres": ["Fantasy", "fantasy"]})
        assert result["genres"] == ["Fantasy"]

    def test_none_input_returns_defaults(self):
        result = sanitize_metadata(None)
        assert result == {"reading_status": None, "tags": [], "genres": []}

    def test_empty_dict_returns_defaults(self):
        result = sanitize_metadata({})
        assert result == {"reading_status": None, "tags": [], "genres": []}

    def test_preserves_empty_lists(self):
        result = sanitize_metadata({"tags": [], "genres": []})
        assert result["tags"] == []
        assert result["genres"] == []


# --- parse_metadata ---


class TestParseMetadata:
    def test_parses_valid_json(self):
        raw = json.dumps({"reading_status": "read", "tags": ["a"]})
        result = parse_metadata(raw)
        assert result["reading_status"] == "read"
        assert result["tags"] == ["a"]

    def test_strips_unknown_keys_from_json(self):
        raw = json.dumps({"reading_status": "read", "extra": "bad"})
        result = parse_metadata(raw)
        assert "extra" not in result

    def test_invalid_json_returns_defaults(self):
        result = parse_metadata("not json {{{")
        assert result == {"reading_status": None, "tags": [], "genres": []}

    def test_none_returns_defaults(self):
        result = parse_metadata(None)
        assert result == {"reading_status": None, "tags": [], "genres": []}

    def test_empty_string_returns_defaults(self):
        result = parse_metadata("")
        assert result == {"reading_status": None, "tags": [], "genres": []}

    def test_json_array_returns_defaults(self):
        """A JSON array (not object) should fallback to defaults."""
        result = parse_metadata('["fiction"]')
        assert result == {"reading_status": None, "tags": [], "genres": []}


# --- metadata_json ---


class TestMetadataJson:
    def test_roundtrip(self):
        original = sanitize_metadata(
            {"reading_status": "reading", "tags": ["a", "b"], "genres": ["fiction"]}
        )
        encoded = metadata_json(original)
        decoded = json.loads(encoded)
        assert decoded == original

    def test_unicode_preserved(self):
        original = sanitize_metadata({"tags": ["日本語", "café"]})
        encoded = metadata_json(original)
        assert "日本語" in encoded
        assert "café" in encoded


# --- get_user_metadata_vocabulary ---


class TestGetUserMetadataVocabulary:
    @staticmethod
    def _setup_db(tmp_path: Path) -> str:
        """Create a fresh DB with schema and a seeded user."""
        db_path = tmp_path / "test.db"
        schema = Path("backend/sql/schema.sql").read_text(encoding="utf-8")
        with closing(sqlite3.connect(db_path)) as conn:
            conn.executescript(schema)
            conn.execute(
                "INSERT INTO users "
                "(id, email, password_hash, password_salt, is_verified) "
                "VALUES (1, 'test@example.com', 'hash', 'salt', 1)",
            )
            conn.commit()
        return str(db_path)

    @staticmethod
    def _insert_book(conn: sqlite3.Connection, metadata: dict) -> None:
        """Insert a minimal book row with given metadata for user 1."""
        image_id = conn.execute(
            "INSERT INTO images (stored_path, user_id) VALUES ('img.jpg', 1)"
        ).lastrowid
        detection_id = conn.execute(
            "INSERT INTO detections (image_id, model, raw_json, user_id) "
            "VALUES (?, 'model', '{}', 1)",
            (image_id,),
        ).lastrowid
        conn.execute(
            "INSERT INTO books (detection_id, title, author, metadata, user_id) "
            "VALUES (?, 'Title', 'Author', ?, 1)",
            (detection_id, json.dumps(metadata)),
        )
        conn.commit()

    def test_returns_empty_custom_when_no_books(self, tmp_path):
        db_path = self._setup_db(tmp_path)
        with closing(sqlite3.connect(db_path)) as conn:
            result = get_user_metadata_vocabulary(conn, user_id=1)
        assert result["reading_statuses"] == []
        assert result["genres"] == []

    def test_excludes_default_statuses_and_genres(self, tmp_path):
        db_path = self._setup_db(tmp_path)
        with closing(sqlite3.connect(db_path)) as conn:
            self._insert_book(
                conn,
                {"reading_status": "reading", "genres": ["fiction", "fantasy"]},
            )
            result = get_user_metadata_vocabulary(conn, user_id=1)
        # "reading" is a default status, so custom should be empty
        assert result["reading_statuses"] == []
        # "fiction" and "fantasy" are defaults, so custom should be empty
        assert result["genres"] == []

    def test_surfaces_custom_values(self, tmp_path):
        db_path = self._setup_db(tmp_path)
        with closing(sqlite3.connect(db_path)) as conn:
            self._insert_book(
                conn,
                {"reading_status": "re-reading", "genres": ["cozy mystery"]},
            )
            result = get_user_metadata_vocabulary(conn, user_id=1)
        assert "re-reading" in result["reading_statuses"]
        assert "cozy mystery" in result["genres"]

    def test_deduplicates_custom_values(self, tmp_path):
        db_path = self._setup_db(tmp_path)
        with closing(sqlite3.connect(db_path)) as conn:
            self._insert_book(
                conn,
                {"reading_status": "re-reading", "genres": ["cozy mystery"]},
            )
            self._insert_book(
                conn,
                {"reading_status": "re-reading", "genres": ["cozy mystery"]},
            )
            result = get_user_metadata_vocabulary(conn, user_id=1)
        assert result["reading_statuses"].count("re-reading") == 1
        assert result["genres"].count("cozy mystery") == 1

    def test_scoped_to_user(self, tmp_path):
        """Ensure vocabulary only includes books for the requested user."""
        db_path = self._setup_db(tmp_path)
        with closing(sqlite3.connect(db_path)) as conn:
            # Add a second user
            conn.execute(
                "INSERT INTO users "
                "(id, email, password_hash, password_salt, is_verified) "
                "VALUES (2, 'other@example.com', 'hash', 'salt', 1)",
            )
            conn.commit()
            # Insert book for user 2 with custom genre
            image_id = conn.execute(
                "INSERT INTO images (stored_path, user_id) VALUES ('img2.jpg', 2)"
            ).lastrowid
            detection_id = conn.execute(
                "INSERT INTO detections (image_id, model, raw_json, user_id) "
                "VALUES (?, 'model', '{}', 2)",
                (image_id,),
            ).lastrowid
            conn.execute(
                "INSERT INTO books (detection_id, title, author, metadata, user_id) "
                "VALUES (?, 'Other', 'Author', ?, 2)",
                (detection_id, json.dumps({"genres": ["user2-genre"]})),
            )
            conn.commit()
            result = get_user_metadata_vocabulary(conn, user_id=1)
        assert "user2-genre" not in result["genres"]


# --- Constant coverage ---


class TestDefaults:
    def test_default_reading_statuses_match_plan(self):
        expected = ["reading", "to read", "read", "abandoned"]
        assert DEFAULT_READING_STATUSES == expected

    def test_default_genres_count(self):
        assert len(DEFAULT_GENRES) == 21
