import { useMemo, useState } from 'react'
import type { BulkMetadataOperations, MetadataVocabularyResponse } from '../api'
import {
  FALLBACK_GENRES,
  FALLBACK_STATUSES,
  mergeOptions,
  normalizeEntries,
} from '../utils/metadata'

type Props = {
  isOpen: boolean
  selectedCount: number
  metadataVocabulary: MetadataVocabularyResponse | null
  onApply: (operations: BulkMetadataOperations) => Promise<void>
  onClose: () => void
}

const toLowerSet = (values: string[]) => new Set(values.map((value) => value.toLowerCase()))

export default function BulkEditModal({
  isOpen,
  selectedCount,
  metadataVocabulary,
  onApply,
  onClose,
}: Props) {
  const [readingStatus, setReadingStatus] = useState('')
  const [addTags, setAddTags] = useState('')
  const [removeTags, setRemoveTags] = useState('')
  const [addGenres, setAddGenres] = useState<string[]>([])
  const [removeGenres, setRemoveGenres] = useState<string[]>([])
  const [addGenreSearch, setAddGenreSearch] = useState('')
  const [removeGenreSearch, setRemoveGenreSearch] = useState('')
  const [isAddGenresOpen, setIsAddGenresOpen] = useState(false)
  const [isRemoveGenresOpen, setIsRemoveGenresOpen] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const readingOptions = useMemo(
    () =>
      mergeOptions(
        metadataVocabulary?.reading_statuses.defaults ?? FALLBACK_STATUSES,
        metadataVocabulary?.reading_statuses.custom,
      ),
    [metadataVocabulary],
  )

  const genreOptions = useMemo(() => {
    const baseOptions = mergeOptions(
      metadataVocabulary?.genres.defaults ?? FALLBACK_GENRES,
      metadataVocabulary?.genres.custom,
    )
    return mergeOptions(baseOptions, [...addGenres, ...removeGenres])
  }, [metadataVocabulary, addGenres, removeGenres])

  const filteredAddGenreOptions = useMemo(() => {
    const query = addGenreSearch.trim().toLowerCase()
    if (!query) return genreOptions
    return genreOptions.filter((genre) => genre.toLowerCase().includes(query))
  }, [genreOptions, addGenreSearch])

  const filteredRemoveGenreOptions = useMemo(() => {
    const query = removeGenreSearch.trim().toLowerCase()
    if (!query) return genreOptions
    return genreOptions.filter((genre) => genre.toLowerCase().includes(query))
  }, [genreOptions, removeGenreSearch])

  if (!isOpen) return null

  // Split comma-separated inputs, trim whitespace, and normalize duplicates for payload safety.
  const parseEntries = (value: string) =>
    normalizeEntries(value.split(',').map((item) => item.trim()))

  const toggleGenre = (value: string, current: string[], setter: (next: string[]) => void) => {
    const cleaned = value.trim()
    if (!cleaned) return
    const normalized = cleaned.toLowerCase()
    const next = current.some((item) => item.toLowerCase() === normalized)
      ? current.filter((item) => item.toLowerCase() !== normalized)
      : [...current, cleaned]
    setter(normalizeEntries(next))
  }

  const formatGenreSummary = (prefix: string, count: number) =>
    `${prefix}: ${
      count === 0 ? 'No genres selected' : `${count} genre${count === 1 ? '' : 's'} selected`
    }`

  // Normalize incoming entries and resolve conflicts so add/remove actions never overlap.
  const buildOperations = (): BulkMetadataOperations => {
    const nextAddTags = parseEntries(addTags)
    const nextRemoveTags = parseEntries(removeTags)
    const nextAddGenres = normalizeEntries(addGenres)
    const nextRemoveGenres = normalizeEntries(removeGenres)

    const removeTagSet = toLowerSet(nextRemoveTags)
    const removeGenreSet = toLowerSet(nextRemoveGenres)

    return {
      add_tags: nextAddTags.filter((tag) => !removeTagSet.has(tag.toLowerCase())),
      remove_tags: nextRemoveTags,
      add_genres: nextAddGenres.filter((genre) => !removeGenreSet.has(genre.toLowerCase())),
      remove_genres: nextRemoveGenres,
      set_status: readingStatus || undefined,
    }
  }

  const operations = buildOperations()
  const hasChanges = Boolean(
    operations.set_status ||
    operations.add_tags?.length ||
    operations.remove_tags?.length ||
    operations.add_genres?.length ||
    operations.remove_genres?.length,
  )

  const resetForm = () => {
    setReadingStatus('')
    setAddTags('')
    setRemoveTags('')
    setAddGenres([])
    setRemoveGenres([])
    setAddGenreSearch('')
    setRemoveGenreSearch('')
    setIsAddGenresOpen(false)
    setIsRemoveGenresOpen(false)
    setError(null)
    setIsSaving(false)
  }

  const handleClose = () => {
    // Reset local state so each bulk edit starts clean and predictable.
    resetForm()
    onClose()
  }

  // Apply the bulk update with optimistic UI state and surface any API error inline.
  const handleApply = async () => {
    if (!hasChanges || isSaving) return
    setIsSaving(true)
    setError(null)
    try {
      await onApply(operations)
      handleClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply bulk edits')
      setIsSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 backdrop-blur-md"
        style={{ backgroundColor: 'rgba(0, 0, 0, 0.8)' }}
        onClick={handleClose}
      />

      <div
        className="relative flex max-h-[90vh] w-full max-w-xl flex-col rounded-3xl border shadow-2xl"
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
              Bulk edit metadata
            </h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              Applies to {selectedCount} selected book{selectedCount === 1 ? '' : 's'}.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close bulk edit modal"
            className="p-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            style={{ color: 'var(--text-muted)' }}
          >
            ✕
          </button>
        </header>

        <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto p-6">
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
              htmlFor="bulk-reading-status"
              className="block text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Reading status
            </label>
            <select
              id="bulk-reading-status"
              aria-label="Reading status"
              value={readingStatus}
              onChange={(event) => setReadingStatus(event.target.value)}
              className="mt-1 w-full rounded-xl border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--message-background)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="">No change</option>
              {readingOptions.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="bulk-add-tags"
              className="block text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Add tags
            </label>
            <input
              id="bulk-add-tags"
              aria-label="Add tags"
              value={addTags}
              onChange={(event) => setAddTags(event.target.value)}
              className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--message-background)',
                color: 'var(--text-primary)',
              }}
              placeholder="favorite, sci-fi"
            />
          </div>

          <div>
            <label
              htmlFor="bulk-remove-tags"
              className="block text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Remove tags
            </label>
            <input
              id="bulk-remove-tags"
              aria-label="Remove tags"
              value={removeTags}
              onChange={(event) => setRemoveTags(event.target.value)}
              className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--message-background)',
                color: 'var(--text-primary)',
              }}
              placeholder="old, donated"
            />
          </div>

          <div>
            <label
              className="block text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Add genres
            </label>
            <div className="mt-1 space-y-2">
              <button
                type="button"
                aria-expanded={isAddGenresOpen}
                aria-haspopup="listbox"
                onClick={() => {
                  setIsAddGenresOpen((open) => !open)
                  setIsRemoveGenresOpen(false)
                }}
                className="flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--message-background)',
                  color: 'var(--text-primary)',
                }}
              >
                <span className="min-w-0 truncate">
                  {formatGenreSummary('Add genres selected', addGenres.length)}
                </span>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M5 7.5l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              {addGenres.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {addGenres.map((genre) => (
                    <button
                      key={genre}
                      type="button"
                      onClick={() => toggleGenre(genre, addGenres, setAddGenres)}
                      aria-label={`Remove genre ${genre}`}
                      className="max-w-full break-words rounded-full border px-3 py-1 text-[10px] uppercase transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                      style={{
                        borderColor: 'var(--accent)',
                        backgroundColor: 'var(--button-hover)',
                        color: 'var(--accent)',
                      }}
                    >
                      <span aria-hidden="true">{genre} ×</span>
                    </button>
                  ))}
                </div>
              ) : null}
              {isAddGenresOpen ? (
                <div
                  className="space-y-2 rounded-xl border p-3"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--message-background)',
                  }}
                >
                  <input
                    value={addGenreSearch}
                    onChange={(event) => setAddGenreSearch(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') {
                        setIsAddGenresOpen(false)
                      }
                    }}
                    autoFocus
                    aria-label="Search genres"
                    name="bulk-add-genre-search"
                    autoComplete="off"
                    placeholder="Search genres…"
                    className="w-full rounded-xl border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--message-background)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <div className="space-y-2">
                    {filteredAddGenreOptions.length === 0 ? (
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        No matches found.
                      </p>
                    ) : (
                      filteredAddGenreOptions.map((genre) => (
                        <label
                          key={genre}
                          className="flex items-center gap-2 text-sm"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          <input
                            type="checkbox"
                            checked={addGenres.some(
                              (value) => value.toLowerCase() === genre.toLowerCase(),
                            )}
                            onChange={() => toggleGenre(genre, addGenres, setAddGenres)}
                            className="h-4 w-4 rounded border"
                            style={{
                              borderColor: 'var(--border-strong)',
                              accentColor: 'var(--accent)',
                            }}
                          />
                          <span>{genre}</span>
                        </label>
                      ))
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          <div>
            <label
              className="block text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Remove genres
            </label>
            <div className="mt-1 space-y-2">
              <button
                type="button"
                aria-expanded={isRemoveGenresOpen}
                aria-haspopup="listbox"
                onClick={() => {
                  setIsRemoveGenresOpen((open) => !open)
                  setIsAddGenresOpen(false)
                }}
                className="flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--message-background)',
                  color: 'var(--text-primary)',
                }}
              >
                <span className="min-w-0 truncate">
                  {formatGenreSummary('Remove genres selected', removeGenres.length)}
                </span>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M5 7.5l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              {removeGenres.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {removeGenres.map((genre) => (
                    <button
                      key={genre}
                      type="button"
                      onClick={() => toggleGenre(genre, removeGenres, setRemoveGenres)}
                      aria-label={`Remove genre ${genre}`}
                      className="max-w-full break-words rounded-full border px-3 py-1 text-[10px] uppercase transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                      style={{
                        borderColor: 'var(--accent)',
                        backgroundColor: 'var(--button-hover)',
                        color: 'var(--accent)',
                      }}
                    >
                      <span aria-hidden="true">{genre} ×</span>
                    </button>
                  ))}
                </div>
              ) : null}
              {isRemoveGenresOpen ? (
                <div
                  className="space-y-2 rounded-xl border p-3"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--message-background)',
                  }}
                >
                  <input
                    value={removeGenreSearch}
                    onChange={(event) => setRemoveGenreSearch(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') {
                        setIsRemoveGenresOpen(false)
                      }
                    }}
                    autoFocus
                    aria-label="Search genres"
                    name="bulk-remove-genre-search"
                    autoComplete="off"
                    placeholder="Search genres…"
                    className="w-full rounded-xl border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--message-background)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <div className="space-y-2">
                    {filteredRemoveGenreOptions.length === 0 ? (
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        No matches found.
                      </p>
                    ) : (
                      filteredRemoveGenreOptions.map((genre) => (
                        <label
                          key={genre}
                          className="flex items-center gap-2 text-sm"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          <input
                            type="checkbox"
                            checked={removeGenres.some(
                              (value) => value.toLowerCase() === genre.toLowerCase(),
                            )}
                            onChange={() => toggleGenre(genre, removeGenres, setRemoveGenres)}
                            className="h-4 w-4 rounded border"
                            style={{
                              borderColor: 'var(--border-strong)',
                              accentColor: 'var(--accent)',
                            }}
                          />
                          <span>{genre}</span>
                        </label>
                      ))
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          <p
            className="text-[11px] uppercase tracking-widest"
            style={{ color: 'var(--text-muted)' }}
          >
            Leave fields blank to skip them.
          </p>
        </div>

        <footer
          className="flex flex-wrap items-center gap-3 border-t p-6"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          <button
            type="button"
            onClick={handleClose}
            className="flex-1 rounded-2xl py-3 text-xs font-bold uppercase tracking-widest transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            style={{
              backgroundColor: 'var(--message-background)',
              color: 'var(--text-primary)',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            disabled={!hasChanges || isSaving}
            className="flex-[2] rounded-2xl py-3 text-xs font-bold uppercase tracking-widest shadow-lg transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--hero-cta-text)',
              boxShadow: '0 4px 14px rgba(96, 165, 250, 0.2)',
            }}
          >
            {isSaving ? 'Applying...' : 'Apply bulk edits'}
          </button>
        </footer>
      </div>
    </div>
  )
}
