from __future__ import annotations

import shutil
import uuid
from pathlib import Path


def copy_image_to_uploads(source_path: str, uploads_dir: str) -> str:
    uploads_path = Path(uploads_dir)
    uploads_path.mkdir(parents=True, exist_ok=True)

    source = Path(source_path)
    extension = source.suffix
    dest = uploads_path / f"{uuid.uuid4().hex}{extension}"

    shutil.copy2(source, dest)
    return str(dest)
