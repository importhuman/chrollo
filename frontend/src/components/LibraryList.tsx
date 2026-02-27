import type { BookRow, MetadataVocabularyResponse } from '../api'
import type { BookMetadata, LoadStatus } from '../types'
import { deleteBook, updateBook } from '../api'
import LibraryMetadataEditor from './LibraryMetadataEditor'
import { metadataEquals, normalizeMetadata, resolveMetadata } from '../utils/metadata'
import { useCallback, useEffect, useMemo, useState } from 'react'

type LibraryLayout = 'grid' | 'list'

type Props = {
  books: BookRow[]
  status: LoadStatus
  error: string | null
  layout: LibraryLayout
  onLayoutChange: (layout: LibraryLayout) => void
  isEditing?: boolean
  onEditingChange?: (editing: boolean) => void
  onDirtyChange?: (dirty: boolean) => void
  selectedCount?: number
  onDeleteSelected?: () => void
  onAddBook?: () => void
  selectedBookIds?: Set<number>
  onSelectionChange?: (ids: Set<number>) => void
  onReloadBooks?: () => void
  metadataVocabulary?: MetadataVocabularyResponse | null
  onBulkEditSelected?: () => void
}

type DraftEdit = {
  title: string
  author: string
  notes: string
  metadata: BookMetadata
}

export default function LibraryList({
  books,
  status,
  error,
  layout,
  onLayoutChange,
  isEditing = false,
  onEditingChange,
  onDirtyChange,
  selectedCount = 0,
  onDeleteSelected,
  onAddBook,
  selectedBookIds = new Set(),
  onSelectionChange,
  onReloadBooks,
  metadataVocabulary = null,
  onBulkEditSelected,
}: Props) {
  // Library controls stay visible in unified and dedicated library views.
  const resolvedLayout = layout
  const canEdit = Boolean(onEditingChange)
  const showBulkDelete = isEditing && selectedCount > 0 && Boolean(onDeleteSelected)
  const showBulkEdit = isEditing && selectedCount > 0 && Boolean(onBulkEditSelected)
  const [draftEdits, setDraftEdits] = useState<Record<number, DraftEdit>>({})

  useEffect(() => {
    if (!isEditing) {
      setDraftEdits({})
      onDirtyChange?.(false)
    }
  }, [isEditing, onDirtyChange])

  const isDirty = useMemo(() => Object.keys(draftEdits).length > 0, [draftEdits])
  useEffect(() => {
    if (isEditing) {
      onDirtyChange?.(isDirty)
    }
  }, [isDirty, isEditing, onDirtyChange])

  const handleSelect = (bookId: number) => {
    const newSelection = new Set(selectedBookIds)
    if (newSelection.has(bookId)) {
      newSelection.delete(bookId)
    } else {
      newSelection.add(bookId)
    }
    onSelectionChange?.(newSelection)
  }

  const handleDelete = async (bookId: number) => {
    if (confirm('Delete this book?')) {
      await deleteBook(bookId)
      // Keep bulk selection in sync when a selected book is removed individually.
      if (selectedBookIds.has(bookId) && onSelectionChange) {
        const nextSelection = new Set(selectedBookIds)
        nextSelection.delete(bookId)
        onSelectionChange(nextSelection)
      }
      onReloadBooks?.()
    }
  }

  const buildDraft = (book: BookRow): DraftEdit => ({
    title: book.title ?? '',
    author: book.author ?? '',
    notes: book.notes ?? '',
    metadata: normalizeMetadata(resolveMetadata(book.metadata)),
  })

  const handleDraftChange = (book: BookRow, field: 'title' | 'author' | 'notes', value: string) => {
    if (!book.id) return
    setDraftEdits((prev) => {
      const existing = prev[book.id!] ?? buildDraft(book)
      return {
        ...prev,
        [book.id!]: {
          ...existing,
          [field]: value,
        },
      }
    })
  }

  const handleCommit = useCallback(
    async (book: BookRow, override?: DraftEdit) => {
      if (!book.id) return
      const draft = override ?? draftEdits[book.id]
      if (!draft) return

      const currentTitle = draft.title.trim() || book.title
      const currentAuthor = draft.author.trim()
      const currentNotes = draft.notes
      const originalNotes = book.notes || ''
      const metadata = normalizeMetadata(draft.metadata)
      const originalMetadata = normalizeMetadata(resolveMetadata(book.metadata))

      const metadataChanged = !metadataEquals(metadata, originalMetadata)

      if (
        currentTitle === book.title &&
        currentAuthor === book.author &&
        currentNotes === originalNotes &&
        !metadataChanged
      ) {
        setDraftEdits((prev) => {
          const next = { ...prev }
          delete next[book.id!]
          return next
        })
        return
      }

      await updateBook(book.id, {
        ...book,
        title: currentTitle,
        author: currentAuthor,
        notes: currentNotes || undefined,
        metadata,
      })

      if (onReloadBooks) {
        await onReloadBooks()
      }

      // Keep draft edits around until reload completes to avoid select flicker.
      setDraftEdits((prev) => {
        const next = { ...prev }
        delete next[book.id!]
        return next
      })
    },
    [draftEdits, onReloadBooks],
  )

  const handleMetadataChange = (book: BookRow, updates: Partial<BookMetadata>) => {
    if (!book.id) return
    let nextDraft: DraftEdit | undefined
    setDraftEdits((prev) => {
      const existing = prev[book.id!] ?? buildDraft(book)
      const normalized = normalizeMetadata({ ...existing.metadata, ...updates })
      nextDraft = { ...existing, metadata: normalized }
      return { ...prev, [book.id!]: nextDraft }
    })
    if (nextDraft) {
      void handleCommit(book, nextDraft)
    }
  }

  const getDraft = (book: BookRow): DraftEdit =>
    book.id ? (draftEdits[book.id] ?? buildDraft(book)) : buildDraft(book)

  return (
    <section
      className="flex h-full flex-col"
      style={{
        backgroundColor: 'var(--card-background)',
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-4 p-6">
        <div>
          <h2
            className="flex items-center gap-2 text-xl font-semibold"
            style={{ color: 'var(--text-primary)' }}
          >
            <span>📚</span> Library
          </h2>
          <p
            className="mt-1 text-xs uppercase tracking-widest"
            style={{ color: 'var(--text-muted)' }}
          >
            {books.length} items total
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/*
            Edit-mode controls live beside the layout toggle so the user can
            switch modes and manage bulk actions without leaving the library.
          */}
          {canEdit && (
            <button
              type="button"
              onClick={() => onEditingChange?.(!isEditing)}
              aria-label="Edit library"
              className="rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wide"
              style={{
                borderColor: 'var(--border-strong)',
                color: isEditing ? 'var(--accent)' : 'var(--text-muted)',
                backgroundColor: isEditing ? 'var(--user-message-background)' : 'transparent',
              }}
            >
              {isEditing ? 'Done' : 'Edit'}
            </button>
          )}
          {isEditing && (
            <button
              type="button"
              onClick={() => onAddBook?.()}
              aria-label="Add book"
              className="rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wide"
              style={{
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
                backgroundColor: 'var(--message-background)',
              }}
            >
              + Add
            </button>
          )}
          {showBulkDelete && (
            <button
              type="button"
              onClick={() => onDeleteSelected?.()}
              aria-label={`Delete selected (${selectedCount})`}
              className="rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wide"
              style={{
                borderColor: 'var(--danger-border)',
                color: 'var(--danger-text)',
                backgroundColor: 'var(--danger-background)',
              }}
            >
              Delete Selected ({selectedCount})
            </button>
          )}
          {showBulkEdit && (
            <button
              type="button"
              onClick={() => onBulkEditSelected?.()}
              aria-label={`Bulk edit selected (${selectedCount})`}
              className="rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wide"
              style={{
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
                backgroundColor: 'var(--message-background)',
              }}
            >
              Bulk Edit ({selectedCount})
            </button>
          )}
          <div
            className="flex rounded-full border p-1"
            style={{
              borderColor: 'var(--border-strong)',
              backgroundColor: 'var(--message-background)',
            }}
          >
            <button
              type="button"
              onClick={() => onLayoutChange('list')}
              aria-label="List view"
              aria-pressed={resolvedLayout === 'list'}
              className="rounded-full px-3 py-1 text-xs font-semibold transition"
              style={{
                backgroundColor: resolvedLayout === 'list' ? 'var(--accent)' : 'transparent',
                color: resolvedLayout === 'list' ? 'var(--hero-cta-text)' : 'var(--text-muted)',
              }}
            >
              List
            </button>
            <button
              type="button"
              onClick={() => onLayoutChange('grid')}
              aria-label="Grid view"
              aria-pressed={resolvedLayout === 'grid'}
              className="rounded-full px-3 py-1 text-xs font-semibold transition"
              style={{
                backgroundColor: resolvedLayout === 'grid' ? 'var(--accent)' : 'transparent',
                color: resolvedLayout === 'grid' ? 'var(--hero-cta-text)' : 'var(--text-muted)',
              }}
            >
              Grid
            </button>
          </div>
          <button
            type="button"
            disabled
            aria-label="Filter library (coming soon)"
            className="rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wide"
            style={{
              borderColor: 'var(--border-strong)',
              color: 'var(--text-muted)',
              backgroundColor: 'var(--card-background)',
            }}
          >
            Filter
          </button>
          <button
            type="button"
            disabled
            aria-label="Sort library (coming soon)"
            className="rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wide"
            style={{
              borderColor: 'var(--border-strong)',
              color: 'var(--text-muted)',
              backgroundColor: 'var(--card-background)',
            }}
          >
            Sort
          </button>
        </div>
      </div>

      <div className="no-scrollbar flex-1 overflow-y-auto p-4">
        {status === 'loading' && (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-20 animate-pulse rounded-2xl"
                style={{ backgroundColor: 'var(--card-background)' }}
              />
            ))}
          </div>
        )}

        {status === 'error' && (
          <div
            className="rounded-2xl border p-4 text-sm"
            style={{
              borderColor: 'var(--danger-border)',
              backgroundColor: 'var(--danger-background)',
              color: 'var(--danger-text)',
            }}
          >
            {error || 'Failed to load library'}
          </div>
        )}

        {status === 'loaded' && books.length === 0 && (
          <div className="py-20 text-center" style={{ color: 'var(--text-muted)' }}>
            <p className="mb-4 text-4xl">📭</p>
            <p className="text-sm">Your library is empty. Scan a shelf to get started!</p>
          </div>
        )}

        <div className="grid gap-3">
          {books.map((book, idx) => {
            const metadata: BookMetadata = book.metadata ?? {
              reading_status: null,
              tags: [],
              genres: [],
            }
            const statusLabel = metadata.reading_status ?? undefined
            const tags = metadata.tags ?? []
            const genres = metadata.genres ?? []
            const bookId = book.id ?? idx
            const isSelected = selectedBookIds.has(bookId)
            const currentDraft = getDraft(book)
            const draftTitle = currentDraft.title
            const draftAuthor = currentDraft.author
            const draftNotes = currentDraft.notes
            const notesId = `notes-${bookId}`
            const genreChipStyle = {
              borderColor: 'var(--accent)',
              color: 'var(--accent)',
              backgroundColor: 'var(--user-message-background)',
            }
            const tagChipStyle = {
              borderColor: 'var(--border-strong)',
              color: 'var(--text-muted)',
              backgroundColor: 'var(--card-background)',
            }

            return (
              <div
                key={book.id || idx}
                className="group rounded-2xl border p-4 transition"
                style={{
                  backgroundColor: isSelected
                    ? 'var(--user-message-background)'
                    : 'var(--message-background)',
                  borderColor: isSelected ? 'var(--accent)' : 'var(--border-strong)',
                }}
              >
                {isEditing && onSelectionChange && book.id !== undefined && (
                  <div className="mb-3 flex items-center justify-between">
                    <input
                      type="checkbox"
                      aria-label="Select book"
                      checked={isSelected}
                      onChange={() => handleSelect(book.id!)}
                      onClick={(event) => event.stopPropagation()}
                      className="h-4 w-4 rounded border-gray-300"
                    />
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation()
                        handleDelete(book.id!)
                      }}
                      className="text-xs font-semibold uppercase tracking-wide"
                      style={{ color: 'var(--danger-text)' }}
                    >
                      Delete
                    </button>
                  </div>
                )}
                {isEditing ? (
                  <div className="space-y-2">
                    <label className="sr-only" htmlFor={`title-${bookId}`}>
                      Title
                    </label>
                    <input
                      id={`title-${bookId}`}
                      aria-label="Title"
                      value={draftTitle}
                      onChange={(event) => handleDraftChange(book, 'title', event.target.value)}
                      onBlur={() => handleCommit(book)}
                      className="w-full rounded-lg border px-2 py-1 text-sm"
                      style={{
                        borderColor: 'var(--border-strong)',
                        backgroundColor: 'var(--card-background)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <label className="sr-only" htmlFor={`author-${bookId}`}>
                      Author
                    </label>
                    <input
                      id={`author-${bookId}`}
                      aria-label="Author"
                      value={draftAuthor}
                      onChange={(event) => handleDraftChange(book, 'author', event.target.value)}
                      onBlur={() => handleCommit(book)}
                      className="w-full rounded-lg border px-2 py-1 text-xs"
                      style={{
                        borderColor: 'var(--border-strong)',
                        backgroundColor: 'var(--card-background)',
                        color: 'var(--text-muted)',
                      }}
                    />
                    <label
                      className="text-[11px] font-semibold uppercase tracking-wider"
                      htmlFor={notesId}
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Notes
                    </label>
                    <textarea
                      id={notesId}
                      aria-label="Notes"
                      value={draftNotes}
                      onChange={(event) => handleDraftChange(book, 'notes', event.target.value)}
                      onBlur={() => handleCommit(book)}
                      rows={3}
                      className="w-full rounded-lg border px-2 py-1 text-xs"
                      style={{
                        borderColor: 'var(--border-strong)',
                        backgroundColor: 'var(--card-background)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    {book.id && (
                      <div className="mt-2">
                        <LibraryMetadataEditor
                          metadata={currentDraft.metadata}
                          metadataVocabulary={metadataVocabulary}
                          onMetadataChange={(updates) => handleMetadataChange(book, updates)}
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <h3
                      className="line-clamp-1 break-words text-sm font-medium"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {book.title}
                    </h3>
                    <p className="mt-1 break-words text-xs" style={{ color: 'var(--text-muted)' }}>
                      {book.author}
                    </p>
                    {book.notes && (
                      <div
                        className="mt-2 rounded-lg border px-2 py-2"
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        {/* Surface saved notes in read-only mode to distinguish them from metadata chips. */}
                        <p
                          className="text-[10px] font-semibold uppercase tracking-wider"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          Notes
                        </p>
                        <p
                          className="mt-1 break-words text-xs"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {book.notes}
                        </p>
                      </div>
                    )}
                  </>
                )}
                {statusLabel && (
                  <span
                    className="mt-2 inline-block max-w-full break-words text-[10px] font-bold uppercase tracking-tighter"
                    style={{
                      color: `var(--status-${statusLabel.toLowerCase().replace(/ /g, '-')})`,
                    }}
                  >
                    {statusLabel}
                  </span>
                )}
                {(genres.length > 0 || tags.length > 0) && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {genres.map((genre) => (
                      <span
                        key={genre}
                        data-chip-kind="genre"
                        className="max-w-full break-words rounded-full border px-2 py-1 text-[10px] uppercase"
                        style={genreChipStyle}
                      >
                        {genre}
                      </span>
                    ))}
                    {tags.map((tag) => (
                      <span
                        key={tag}
                        data-chip-kind="tag"
                        className="max-w-full break-words rounded-full border px-2 py-1 text-[10px] uppercase"
                        style={tagChipStyle}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
