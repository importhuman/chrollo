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
  selectedBookIds?: Set<number>
  onSelectionChange?: (ids: Set<number>) => void
  selectedCount?: number
  onDeleteSelected?: () => void
  onBulkEditSelected?: () => void
  onAddBook?: () => void
  onReloadBooks?: () => void
  metadataVocabulary?: MetadataVocabularyResponse | null
}

type DraftEdit = {
  title: string
  author: string
  notes: string
  metadata: BookMetadata
}

export default function LibraryGrid({
  books,
  status,
  error,
  layout,
  onLayoutChange,
  isEditing = false,
  onEditingChange,
  onDirtyChange,
  selectedBookIds = new Set(),
  onSelectionChange,
  selectedCount = 0,
  onDeleteSelected,
  onBulkEditSelected,
  onAddBook,
  onReloadBooks,
  metadataVocabulary = null,
}: Props) {
  const [failedCovers, setFailedCovers] = useState<Set<string>>(new Set())
  const [draftEdits, setDraftEdits] = useState<Record<number, DraftEdit>>({})
  const canEdit = Boolean(onEditingChange)
  const showBulkDelete = isEditing && selectedCount > 0 && Boolean(onDeleteSelected)
  const showBulkEdit = isEditing && selectedCount > 0 && Boolean(onBulkEditSelected)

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

  const handleCoverError = (isbn: string) => {
    setFailedCovers((prev) => new Set(prev).add(isbn))
  }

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

        {/*
          The view toggle is only wired to layout state for now; filters/sorts are
          placeholder UI to signal future functionality without changing behavior.
        */}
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
              aria-pressed={layout === 'list'}
              className="rounded-full px-3 py-1 text-xs font-semibold transition"
              style={{
                backgroundColor: layout === 'list' ? 'var(--accent)' : 'transparent',
                color: layout === 'list' ? 'var(--hero-cta-text)' : 'var(--text-muted)',
              }}
            >
              List
            </button>
            <button
              type="button"
              onClick={() => onLayoutChange('grid')}
              aria-label="Grid view"
              aria-pressed={layout === 'grid'}
              className="rounded-full px-3 py-1 text-xs font-semibold transition"
              style={{
                backgroundColor: layout === 'grid' ? 'var(--accent)' : 'transparent',
                color: layout === 'grid' ? 'var(--hero-cta-text)' : 'var(--text-muted)',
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

      <div className="no-scrollbar flex-1 overflow-y-auto p-6">
        {status === 'loading' && (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-64 animate-pulse rounded-2xl"
                style={{ backgroundColor: 'var(--message-background)' }}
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

        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {books.map((book, idx) => {
            const metadata: BookMetadata = book.metadata ?? {
              reading_status: null,
              tags: [],
              genres: [],
            }
            const statusLabel = metadata.reading_status ?? undefined
            const tags = metadata.tags ?? []
            const genres = metadata.genres ?? []
            const hasCover = !!book.isbn && !failedCovers.has(book.isbn)
            const coverSrc = hasCover ? `/covers/${book.isbn}.jpg` : undefined
            const bookId = book.id ?? idx
            const isSelected = selectedBookIds.has(bookId)
            const currentDraft = getDraft(book)
            const draftTitle = currentDraft.title
            const draftAuthor = currentDraft.author
            const draftNotes = currentDraft.notes
            const notesId = `notes-${bookId}`

            return (
              <article
                key={book.id || idx}
                className="group rounded-2xl border p-3 transition"
                style={{
                  borderColor: isSelected ? 'var(--accent)' : 'var(--border-strong)',
                  backgroundColor: isSelected
                    ? 'var(--user-message-background)'
                    : 'var(--message-background)',
                }}
              >
                {isEditing && onSelectionChange && book.id !== undefined && (
                  <div className="mb-2 flex items-center justify-end">
                    <input
                      type="checkbox"
                      aria-label="Select book"
                      checked={isSelected}
                      onChange={() => handleSelect(book.id!)}
                      onClick={(e) => e.stopPropagation()}
                      className="h-4 w-4 rounded border-gray-300"
                    />
                  </div>
                )}
                <div
                  className="relative aspect-[2/3] overflow-hidden rounded-xl border"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--card-background)',
                  }}
                >
                  {hasCover ? (
                    <img
                      src={coverSrc}
                      alt={book.title}
                      loading="lazy"
                      onError={() => book.isbn && handleCoverError(book.isbn)}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <span
                        className="text-4xl font-bold opacity-30"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        📖
                      </span>
                    </div>
                  )}
                </div>
                <div className="mt-3 space-y-2">
                  {isEditing ? (
                    <>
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
                        <div className="mt-4">
                          <LibraryMetadataEditor
                            metadata={currentDraft.metadata}
                            metadataVocabulary={metadataVocabulary}
                            onMetadataChange={(updates) => handleMetadataChange(book, updates)}
                          />
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <h3
                        className="line-clamp-2 break-words text-sm font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {book.title}
                      </h3>
                      <p className="break-words text-xs" style={{ color: 'var(--text-muted)' }}>
                        {book.author}
                      </p>
                      {book.notes && (
                        <div
                          className="rounded-lg border px-2 py-2"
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
                </div>
                {(statusLabel || tags.length > 0 || genres.length > 0) && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {statusLabel && (
                      <span
                        className="max-w-full break-words rounded-full border px-2 py-1 text-[10px] font-semibold uppercase"
                        style={{
                          borderColor: 'var(--border-strong)',
                          color: `var(--status-${statusLabel.toLowerCase().replace(/ /g, '-')})`,
                          backgroundColor: 'var(--card-background)',
                        }}
                      >
                        {statusLabel}
                      </span>
                    )}
                    {genres.slice(0, 2).map((genre) => (
                      <span
                        key={genre}
                        className="max-w-full break-words rounded-full border px-2 py-1 text-[10px] font-semibold uppercase"
                        style={{
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-muted)',
                          backgroundColor: 'var(--card-background)',
                        }}
                      >
                        {genre}
                      </span>
                    ))}
                    {genres.length > 2 && (
                      <span
                        className="max-w-full break-words rounded-full border px-2 py-1 text-[10px] font-semibold uppercase"
                        style={{
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-muted)',
                          backgroundColor: 'var(--card-background)',
                        }}
                      >
                        +{genres.length - 2}
                      </span>
                    )}
                    {tags.slice(0, 2).map((tag) => (
                      <span
                        key={tag}
                        className="max-w-full break-words rounded-full border px-2 py-1 text-[10px] font-semibold uppercase"
                        style={{
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-muted)',
                          backgroundColor: 'var(--card-background)',
                        }}
                      >
                        {tag}
                      </span>
                    ))}
                    {tags.length > 2 && (
                      <span
                        className="max-w-full break-words rounded-full border px-2 py-1 text-[10px] font-semibold uppercase"
                        style={{
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-muted)',
                          backgroundColor: 'var(--card-background)',
                        }}
                      >
                        +{tags.length - 2}
                      </span>
                    )}
                  </div>
                )}
                {isEditing && book.id !== undefined && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleDelete(book.id!)
                    }}
                    className="mt-3 w-full rounded-lg py-2 text-xs font-medium transition"
                    style={{
                      backgroundColor: 'var(--danger-background)',
                      color: 'var(--danger-text)',
                    }}
                  >
                    Delete
                  </button>
                )}
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
