import os
import sys

from dotenv import load_dotenv

from backend.app.services.detection import detect_books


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

    try:
        print(f"Analyzing {image_path}...")
        result = detect_books(image_path)

        print("\nDetected Books:")
        for book in result.books:
            print(f"- {book.title} by {book.author}")
    except Exception as exc:
        print(f"Error during detection: {exc}")
        sys.exit(1)


if __name__ == "__main__":
    main()
