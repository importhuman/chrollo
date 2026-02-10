import os
import sys

from dotenv import load_dotenv

from backend.app.config import get_db_path
from backend.app.database import is_db_initialized
from backend.app.services.detection import detect_books
from backend.app.services.persistence import persist_detection_success


def print_usage() -> None:
    print("Usage: python backend/cli.py <path_to_image>")


def main() -> None:
    load_dotenv()

    if len(sys.argv) < 2:
        print_usage()
        sys.exit(1)

    image_path = sys.argv[1]
    if not os.path.exists(image_path):
        print(f"Error: File {image_path} not found.")
        sys.exit(1)

    db_path = get_db_path()
    if not is_db_initialized(db_path):
        print("DB not initialized; run `make db-init` before running the CLI")
        sys.exit(1)

    try:
        print(f"Analyzing {image_path}...")
        result, raw_json = detect_books(
            image_path, user_message="Please identify the books in this image."
        )
        _, _ = persist_detection_success(
            image_path, "gemini/gemini-3-flash-preview", raw_json, result, user_id=1
        )

        print("\nDetected Books:")
        for book in result.books:
            print(f"- {book.title} by {book.author}")
    except Exception as exc:
        print(f"Error during detection: {exc}")
        sys.exit(1)


if __name__ == "__main__":
    main()
