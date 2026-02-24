import { useMemo, useState } from 'react'
import type { BookMetadata, DetectedBook, PendingDraft } from '../types'
import type { MetadataVocabularyResponse } from '../api'

type Props = {
  isOpen: boolean
  pendingDraft: PendingDraft | null
  isPersisting: boolean
  persistError: string | null
  onFieldChange: (index: number, field: 'title' | 'author' | 'notes', value: string) => void
  onRemove: (index: number) => void
  onSave: (books: DetectedBook[]) => Promise<void>
  onClose: () => void
  onMetadataChange: (index: number, updates: Partial<BookMetadata>) => void
  metadataVocabulary: MetadataVocabularyResponse | null
  metadataLoading: boolean
  metadataError?: string | null
}

import {
  FALLBACK_GENRES,
  FALLBACK_STATUSES,
  mergeOptions,
  resolveMetadata,
} from '../utils/metadata'

export default function EditDraftModal({
  isOpen,
  pendingDraft,
  isPersisting,
  persistError,
  onFieldChange,
  onMetadataChange,
  onRemove,
  onSave,
  onClose,
  metadataVocabulary,
  metadataLoading,
  metadataError,
}: Props) {
  const [tagInputs, setTagInputs] = useState<Record<string, string>>({})
  const [genreInputs, setGenreInputs] = useState<Record<string, string>>({})

  const readingOptions = useMemo(
    () =>
      mergeOptions(
        metadataVocabulary?.reading_statuses.defaults ?? FALLBACK_STATUSES,
        metadataVocabulary?.reading_statuses.custom,
      ),
    [metadataVocabulary],
  )

  const genreOptions = useMemo(
    () =>
      mergeOptions(
        metadataVocabulary?.genres.defaults ?? FALLBACK_GENRES,
        metadataVocabulary?.genres.custom,
      ),
    [metadataVocabulary],
  )

  if (!isOpen || !pendingDraft) return null

  const handleAddTag = (index: number, bookKey: string) => {
    const value = tagInputs[bookKey]?.trim()
    if (!value) return
    const currentTags = pendingDraft.books[index]?.metadata?.tags ?? []
    if (currentTags.includes(value)) {
      setTagInputs((prev) => ({ ...prev, [bookKey]: '' }))
      return
    }
    onMetadataChange(index, { tags: [...currentTags, value] })
    setTagInputs((prev) => ({ ...prev, [bookKey]: '' }))
  }

  const handleRemoveTag = (index: number, tag: string) => {
    const currentTags = pendingDraft.books[index]?.metadata?.tags ?? []
    onMetadataChange(index, { tags: currentTags.filter((item) => item !== tag) })
  }

  const handleToggleGenre = (index: number, genre: string) => {
    const currentGenres = pendingDraft.books[index]?.metadata?.genres ?? []
    if (currentGenres.includes(genre)) {
      onMetadataChange(index, { genres: currentGenres.filter((item) => item !== genre) })
      return
    }
    onMetadataChange(index, { genres: [...currentGenres, genre] })
  }

  const handleAddGenre = (index: number, bookKey: string) => {
    const value = genreInputs[bookKey]?.trim()
    if (!value) return
    const currentGenres = pendingDraft.books[index]?.metadata?.genres ?? []
    if (currentGenres.includes(value)) {
      setGenreInputs((prev) => ({ ...prev, [bookKey]: '' }))
      return
    }
    onMetadataChange(index, { genres: [...currentGenres, value] })
    setGenreInputs((prev) => ({ ...prev, [bookKey]: '' }))
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 backdrop-blur-md"
        style={{ backgroundColor: 'rgba(0, 0, 0, 0.8)' }}
        onClick={onClose}
      />

      <div
        className="relative flex max-h-[90vh] w-full max-w-2xl flex-col rounded-3xl border shadow-2xl"
        style={{
          backgroundColor: 'var(--card-background)',
          borderColor: 'var(--border-strong)',
        }}
      >
        <header
          className="flex items-center justify-between border-b p-6"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          <div>
            <h2 className="text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>
              Review & Save
            </h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              Verify or edit the books detected by the assistant.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close review modal"
            className="p-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            style={{ color: 'var(--text-muted)' }}
          >
            ✕
          </button>
        </header>

        <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto p-6">
          {metadataLoading && (
            <p className="text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Updating metadata vocabulary…
            </p>
          )}
          {metadataError && (
            <p className="text-center text-xs" style={{ color: 'var(--danger-text)' }}>
              {metadataError}
            </p>
          )}
          {pendingDraft.books.length === 0 ? (
            <p className="py-10 text-center italic" style={{ color: 'var(--text-muted)' }}>
              All books removed.
            </p>
          ) : (
            pendingDraft.books.map((book, index) => {
              const metadata = resolveMetadata(book.metadata)
              const bookKey = String(
                book.id ?? `${book.title ?? 'untitled'}-${book.author ?? 'unknown'}`,
              )
              return (
                <div
                  key={book.id ?? `${book.title ?? 'untitled'}-${book.author ?? 'unknown'}`}
                  className="space-y-4 rounded-2xl border p-4"
                  style={{
                    backgroundColor: 'var(--message-background)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  <div className="flex flex-col gap-4 md:flex-row md:items-start">
                    <div className="grid flex-1 min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
                      <div className="space-y-1">
                        <label
                          htmlFor={`title-${index}`}
                          className="text-[10px] font-bold uppercase tracking-widest"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          Title
                        </label>
                        <input
                          id={`title-${index}`}
                          name={`title-${index}`}
                          autoComplete="off"
                          value={book.title || ''}
                          onChange={(e) => onFieldChange(index, 'title', e.target.value)}
                          className="w-full border-b bg-transparent py-1 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                          style={{
                            borderColor: 'var(--border-strong)',
                            color: 'var(--text-primary)',
                          }}
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor={`author-${index}`}
                          className="text-[10px] font-bold uppercase tracking-widest"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          Author
                        </label>
                        <input
                          id={`author-${index}`}
                          name={`author-${index}`}
                          autoComplete="off"
                          value={book.author || ''}
                          onChange={(e) => onFieldChange(index, 'author', e.target.value)}
                          className="w-full border-b bg-transparent py-1 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                          style={{
                            borderColor: 'var(--border-strong)',
                            color: 'var(--text-primary)',
                          }}
                        />
                      </div>
                      <div className="space-y-1 md:col-span-2">
                        <label
                          htmlFor={`notes-${index}`}
                          className="text-[10px] font-bold uppercase tracking-widest"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          Notes
                        </label>
                        <textarea
                          id={`notes-${index}`}
                          name={`notes-${index}`}
                          value={book.notes ?? ''}
                          onChange={(e) => onFieldChange(index, 'notes', e.target.value)}
                          rows={3}
                          className="w-full rounded-2xl border bg-transparent px-3 py-2 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                          style={{
                            borderColor: 'var(--border-strong)',
                            color: 'var(--text-primary)',
                          }}
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemove(index)}
                      aria-label={`Remove book ${index + 1}`}
                      className="tooltip-trigger mt-4 self-start p-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                      style={{ color: 'var(--text-muted)' }}
                      data-tooltip="Remove book"
                    >
                      🗑️
                    </button>
                  </div>

                  <div className="space-y-3">
                    <div className="space-y-1">
                      <p
                        className="text-[10px] font-bold uppercase tracking-widest"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Reading status
                      </p>
                      <select
                        value={metadata.reading_status ?? ''}
                        onChange={(event) =>
                          onMetadataChange(index, { reading_status: event.target.value || null })
                        }
                        className="w-full rounded-2xl border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                        style={{
                          borderColor: 'var(--border-strong)',
                          backgroundColor: 'var(--message-background)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <option value="">Select status</option>
                        {readingOptions.map((value) => (
                          <option key={value} value={value}>
                            {value}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <p
                        className="text-[10px] font-bold uppercase tracking-widest"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Reading genres
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {genreOptions.map((genre) => {
                          const active = metadata.genres.includes(genre)
                          return (
                            <button
                              key={genre}
                              type="button"
                              onClick={() => handleToggleGenre(index, genre)}
                              className="rounded-full border px-3 py-1 text-[10px] uppercase transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                              style={{
                                borderColor: active ? 'var(--accent)' : 'var(--border-strong)',
                                backgroundColor: active ? 'var(--button-hover)' : 'transparent',
                                color: active ? 'var(--accent)' : 'var(--text-muted)',
                              }}
                            >
                              {genre}
                            </button>
                          )
                        })}
                      </div>
                      {/* Allow the add-row controls to wrap on narrow widths so buttons stay inside the card. */}
                      <div className="flex flex-wrap gap-2">
                        <input
                          value={genreInputs[bookKey] ?? ''}
                          onChange={(event) =>
                            setGenreInputs((prev) => ({ ...prev, [bookKey]: event.target.value }))
                          }
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault()
                              handleAddGenre(index, bookKey)
                            }
                          }}
                          placeholder="Add a new genre…"
                          className="min-w-0 flex-1 rounded-2xl border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                          style={{
                            borderColor: 'var(--border-strong)',
                            backgroundColor: 'var(--message-background)',
                            color: 'var(--text-primary)',
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => handleAddGenre(index, bookKey)}
                          className="rounded-2xl border px-3 py-2 text-xs font-semibold uppercase tracking-[0.4em]"
                          style={{
                            borderColor: 'var(--border-strong)',
                            color: 'var(--text-muted)',
                          }}
                        >
                          Add
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <p
                        className="text-[10px] font-bold uppercase tracking-[0.4em]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Tags
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {metadata.tags.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => handleRemoveTag(index, tag)}
                            className="rounded-full border px-3 py-1 text-[10px] uppercase"
                            style={{
                              borderColor: 'var(--border-strong)',
                              color: 'var(--text-muted)',
                            }}
                          >
                            {tag} ×
                          </button>
                        ))}
                      </div>
                      {/* Allow the add-row controls to wrap on narrow widths so buttons stay inside the card. */}
                      <div className="flex flex-wrap gap-2">
                        <input
                          value={tagInputs[bookKey] ?? ''}
                          onChange={(event) =>
                            setTagInputs((prev) => ({ ...prev, [bookKey]: event.target.value }))
                          }
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault()
                              handleAddTag(index, bookKey)
                            }
                          }}
                          placeholder="Add a tag…"
                          className="min-w-0 flex-1 rounded-2xl border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                          style={{
                            borderColor: 'var(--border-strong)',
                            backgroundColor: 'var(--message-background)',
                            color: 'var(--text-primary)',
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => handleAddTag(index, bookKey)}
                          className="rounded-2xl border px-3 py-2 text-xs font-semibold uppercase tracking-[0.4em]"
                          style={{
                            borderColor: 'var(--border-strong)',
                            color: 'var(--text-muted)',
                          }}
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>

        <footer
          className="flex flex-col gap-3 border-t p-6"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          {persistError && (
            <p className="mb-2 text-center text-xs" style={{ color: 'var(--danger-text)' }}>
              {persistError}
            </p>
          )}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={onClose}
              disabled={isPersisting}
              className="w-full rounded-2xl py-3 text-xs font-bold uppercase tracking-widest transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 sm:w-auto sm:flex-1"
              style={{
                backgroundColor: 'var(--message-background)',
                color: 'var(--text-primary)',
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onSave(pendingDraft.books)}
              disabled={isPersisting || pendingDraft.books.length === 0}
              className="w-full rounded-2xl py-3 text-xs font-bold uppercase tracking-widest shadow-lg transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 sm:w-auto sm:flex-[2]"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--hero-cta-text)',
                boxShadow: '0 4px 14px rgba(96, 165, 250, 0.2)',
              }}
            >
              {isPersisting ? 'Saving…' : 'Save to Library'}
            </button>
          </div>
        </footer>
      </div>
    </div>
  )
}
