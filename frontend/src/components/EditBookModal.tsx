import { useState } from 'react'
import type { BookRow } from '../api'

type Props = {
  isOpen: boolean
  onSave: (book: Omit<BookRow, 'id'>) => Promise<void>
  onClose: () => void
}

export default function EditBookModal({ isOpen, onSave, onClose }: Props) {
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [isbn, setIsbn] = useState('')
  const [notes, setNotes] = useState('')
  const [status, setStatus] = useState('')
  const [tags, setTags] = useState('')
  const [genres, setGenres] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSave = async () => {
    if (!title.trim()) {
      setError('Title is required')
      return
    }

    setIsSaving(true)
    setError(null)

    try {
      await onSave({
        title: title.trim(),
        author: author.trim(),
        isbn: isbn.trim() || undefined,
        notes: notes.trim() || undefined,
        metadata: {
          reading_status: status || null,
          tags: tags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
          genres: genres
            .split(',')
            .map((g) => g.trim())
            .filter(Boolean),
        },
      })
      handleClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save book')
    } finally {
      setIsSaving(false)
    }
  }

  const handleClose = () => {
    setTitle('')
    setAuthor('')
    setIsbn('')
    setNotes('')
    setStatus('')
    setTags('')
    setGenres('')
    setError(null)
    onClose()
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 backdrop-blur-md"
        style={{ backgroundColor: 'rgba(0, 0, 0, 0.8)' }}
        onClick={handleClose}
      />

      <div
        className="relative flex max-h-[90vh] w-full max-w-lg flex-col rounded-3xl border shadow-2xl"
        style={{
          backgroundColor: 'var(--card-background)',
          borderColor: 'var(--border-strong)',
        }}
      >
        <header
          className="flex items-center justify-between border-b p-6"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          <h2 className="text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>
            Add New Book
          </h2>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-2 transition hover:bg-[var(--message-background)]"
            aria-label="Close"
          >
            <span style={{ color: 'var(--text-muted)' }}>✕</span>
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div
              className="rounded-xl border p-3 text-sm"
              style={{
                borderColor: 'var(--danger-border)',
                backgroundColor: 'var(--danger-background)',
                color: 'var(--danger-text)',
              }}
            >
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="title"
              className="block text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Title *
            </label>
            <input
              id="title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-xl border p-3 text-sm"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--message-background)',
                color: 'var(--text-primary)',
              }}
              placeholder="Enter book title"
            />
          </div>

          <div>
            <label
              htmlFor="author"
              className="block text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Author
            </label>
            <input
              id="author"
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              className="mt-1 w-full rounded-xl border p-3 text-sm"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--message-background)',
                color: 'var(--text-primary)',
              }}
              placeholder="Enter author name"
            />
          </div>

          <div>
            <label
              htmlFor="isbn"
              className="block text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              ISBN
            </label>
            <input
              id="isbn"
              type="text"
              value={isbn}
              onChange={(e) => setIsbn(e.target.value)}
              className="mt-1 w-full rounded-xl border p-3 text-sm"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--message-background)',
                color: 'var(--text-primary)',
              }}
              placeholder="978..."
            />
          </div>

          <div>
            <label
              htmlFor="status"
              className="block text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Reading Status
            </label>
            <select
              id="status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="mt-1 w-full rounded-xl border p-3 text-sm"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--message-background)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="">Select status</option>
              <option value="to read">To Read</option>
              <option value="reading">Reading</option>
              <option value="read">Read</option>
              <option value="abandoned">Abandoned</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="tags"
              className="block text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Tags (comma separated)
            </label>
            <input
              id="tags"
              type="text"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              className="mt-1 w-full rounded-xl border p-3 text-sm"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--message-background)',
                color: 'var(--text-primary)',
              }}
              placeholder="favorite, sci-fi, owned"
            />
          </div>

          <div>
            <label
              htmlFor="genres"
              className="block text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Genres (comma separated)
            </label>
            <input
              id="genres"
              type="text"
              value={genres}
              onChange={(e) => setGenres(e.target.value)}
              className="mt-1 w-full rounded-xl border p-3 text-sm"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--message-background)',
                color: 'var(--text-primary)',
              }}
              placeholder="fiction, fantasy, adventure"
            />
          </div>

          <div>
            <label
              htmlFor="notes"
              className="block text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Notes
            </label>
            <textarea
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              className="mt-1 w-full rounded-xl border p-3 text-sm"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--message-background)',
                color: 'var(--text-primary)',
              }}
              placeholder="Add notes about this book"
            />
          </div>
        </div>

        <footer
          className="flex flex-col gap-3 border-t p-6 sm:flex-row sm:justify-end"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          <button
            type="button"
            onClick={handleClose}
            className="w-full rounded-xl px-4 py-2 text-sm font-medium transition sm:w-auto"
            style={{
              backgroundColor: 'var(--message-background)',
              color: 'var(--text-primary)',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="w-full rounded-xl px-4 py-2 text-sm font-medium transition disabled:opacity-50 sm:w-auto"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--hero-cta-text)',
            }}
          >
            {isSaving ? 'Saving...' : 'Add Book'}
          </button>
        </footer>
      </div>
    </div>
  )
}
