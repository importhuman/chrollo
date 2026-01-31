from pathlib import Path

from backend.app.schemas import Book
from backend.app.services.drafts import create_draft, delete_draft, load_draft


def test_draft_round_trip(tmp_path):
    drafts_dir = tmp_path / "drafts"
    drafts_dir.mkdir()

    original_books = [Book(title="Deep Work", author="Cal Newport")]
    draft = create_draft(
        drafts_dir=str(drafts_dir),
        original_filename="shelf.jpg",
        image_bytes=b"fake image bytes",
        model="gemini-3",
        raw_json='{"books": []}',
        user_message="Please detect books",
        books=original_books,
    )

    assert draft.model == "gemini-3"
    assert draft.raw_json == '{"books": []}'
    assert draft.books == original_books
    assert Path(draft.image_path).exists()

    loaded = load_draft(drafts_dir=str(drafts_dir), draft_id=draft.draft_id)
    assert loaded.model == draft.model
    assert loaded.raw_json == draft.raw_json
    assert loaded.books == draft.books
    assert Path(loaded.image_path).exists()

    delete_draft(drafts_dir=str(drafts_dir), draft_id=draft.draft_id)
    metadata_path = Path(drafts_dir) / f"{draft.draft_id}.json"
    assert not metadata_path.exists()
    assert not Path(loaded.image_path).exists()
