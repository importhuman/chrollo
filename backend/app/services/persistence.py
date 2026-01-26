from __future__ import annotations

import json
import sqlite3
from pathlib import Path
from typing import Iterable

from backend.app import config
from backend.app.database import (
    connect,
    insert_books,
    insert_detection,
    insert_image,
    is_db_initialized,
)
from backend.app.schemas import DetectionResult
from backend.app.services.storage import copy_image_to_uploads


def persist_detection_success(
    original_image_path: str,
    model: str,
    raw_json: str,
    result: DetectionResult,
) -> None:
    db_path = config.get_db_path()
    if not is_db_initialized(db_path):
        raise RuntimeError(
            "DB not initialized; run `make db-init` before running the CLI"
        )

    stored_path = copy_image_to_uploads(original_image_path, config.get_uploads_dir())

    with connect(db_path) as conn:
        image_id = insert_image(conn, stored_path)
        detection_id = insert_detection(conn, image_id, model, raw_json)
        insert_books(conn, detection_id, result.books)
