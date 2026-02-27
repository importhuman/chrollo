import type { MetadataVocabularyResponse } from '../api'
import type { BookMetadata } from '../types'
import { useMemo, useState, type ChangeEvent } from 'react'
import {
  FALLBACK_GENRES,
  FALLBACK_STATUSES,
  mergeOptions,
  normalizeEntries,
} from '../utils/metadata'

type Props = {
  metadata: BookMetadata
  metadataVocabulary: MetadataVocabularyResponse | null
  onMetadataChange: (updates: Partial<BookMetadata>) => void
}

const isValueActive = (values: string[], candidate: string) =>
  values.some((value) => value.toLowerCase() === candidate.trim().toLowerCase())

export default function LibraryMetadataEditor({
  metadata,
  metadataVocabulary,
  onMetadataChange,
}: Props) {
  const [tagInput, setTagInput] = useState('')
  const [genreInput, setGenreInput] = useState('')
  const [genreSearch, setGenreSearch] = useState('')
  const [isGenreDropdownOpen, setIsGenreDropdownOpen] = useState(false)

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
    return mergeOptions(baseOptions, metadata.genres)
  }, [metadataVocabulary, metadata.genres])

  const filteredGenreOptions = useMemo(() => {
    const query = genreSearch.trim().toLowerCase()
    if (!query) return genreOptions
    return genreOptions.filter((genre) => genre.toLowerCase().includes(query))
  }, [genreOptions, genreSearch])

  const handleReadingStatusChange = (event: ChangeEvent<HTMLSelectElement>) => {
    onMetadataChange({ reading_status: event.target.value || null })
  }

  const handleToggleGenre = (genre: string) => {
    const cleaned = genre.trim()
    if (!cleaned) return
    const nextGenres = isValueActive(metadata.genres, cleaned)
      ? metadata.genres.filter((value) => value.toLowerCase() !== cleaned.toLowerCase())
      : [...metadata.genres, cleaned]
    onMetadataChange({ genres: normalizeEntries(nextGenres) })
  }

  const handleAddGenre = () => {
    const candidate = genreInput.trim()
    if (!candidate) return
    if (isValueActive(metadata.genres, candidate)) {
      setGenreInput('')
      return
    }
    onMetadataChange({ genres: normalizeEntries([...metadata.genres, candidate]) })
    setGenreInput('')
  }

  const handleAddTag = () => {
    const candidate = tagInput.trim()
    if (!candidate) return
    if (isValueActive(metadata.tags, candidate)) {
      setTagInput('')
      return
    }
    onMetadataChange({ tags: normalizeEntries([...metadata.tags, candidate]) })
    setTagInput('')
  }

  const handleRemoveTag = (tag: string) => {
    onMetadataChange({
      tags: metadata.tags.filter((value) => value.toLowerCase() !== tag.toLowerCase()),
    })
  }

  return (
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
          onChange={handleReadingStatusChange}
          aria-label="Book reading status"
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
        <div className="space-y-2">
          <button
            type="button"
            aria-expanded={isGenreDropdownOpen}
            aria-haspopup="listbox"
            onClick={() => setIsGenreDropdownOpen((open) => !open)}
            className="flex w-full items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-left text-sm transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            style={{
              borderColor: 'var(--border-strong)',
              backgroundColor: 'var(--message-background)',
              color: 'var(--text-primary)',
            }}
          >
            <span className="min-w-0 truncate">
              {metadata.genres.length === 0
                ? 'No genres selected'
                : `${metadata.genres.length} genre${metadata.genres.length === 1 ? '' : 's'} selected`}
            </span>
            <svg
              data-testid="genre-dropdown-caret"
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
          {metadata.genres.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {metadata.genres.map((genre) => (
                <button
                  key={genre}
                  type="button"
                  onClick={() => handleToggleGenre(genre)}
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
          {isGenreDropdownOpen ? (
            <div
              className="space-y-2 rounded-2xl border p-3"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--message-background)',
              }}
            >
              <input
                value={genreSearch}
                onChange={(event) => setGenreSearch(event.target.value)}
                onKeyDown={(event) => {
                  // Close the dropdown on Escape to mirror native select behavior.
                  if (event.key === 'Escape') {
                    setIsGenreDropdownOpen(false)
                  }
                }}
                // Auto-focus so keyboard events (like Escape) are captured immediately.
                autoFocus
                aria-label="Search genres"
                name="genre-search"
                autoComplete="off"
                placeholder="Search genres…"
                className="w-full rounded-2xl border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--message-background)',
                  color: 'var(--text-primary)',
                }}
              />
              <div className="space-y-2">
                {filteredGenreOptions.length === 0 ? (
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    No matches found.
                  </p>
                ) : (
                  filteredGenreOptions.map((genre) => (
                    <label
                      key={genre}
                      className="flex items-center gap-2 text-sm"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      <input
                        type="checkbox"
                        checked={isValueActive(metadata.genres, genre)}
                        onChange={() => handleToggleGenre(genre)}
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
        {/* Allow the add-row controls to wrap on narrow widths so buttons stay inside the card. */}
        <div className="flex flex-wrap gap-2">
          <input
            value={genreInput}
            onChange={(event) => setGenreInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                handleAddGenre()
              }
            }}
            aria-label="Add a new genre"
            name="new-genre"
            autoComplete="off"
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
            onClick={handleAddGenre}
            className="rounded-2xl border px-3 py-2 text-xs font-semibold uppercase tracking-[0.4em] transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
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
          className="text-[10px] font-bold uppercase tracking-[0.3em]"
          style={{ color: 'var(--text-muted)' }}
        >
          Tags
        </p>
        <div className="flex flex-wrap gap-2">
          {metadata.tags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => handleRemoveTag(tag)}
              className="max-w-full break-words rounded-full border px-3 py-1 text-[10px] uppercase transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}
            >
              {tag} ×
            </button>
          ))}
        </div>
        {/* Allow the add-row controls to wrap on narrow widths so buttons stay inside the card. */}
        <div className="flex flex-wrap gap-2">
          <input
            value={tagInput}
            onChange={(event) => setTagInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                handleAddTag()
              }
            }}
            aria-label="Add a tag"
            name="new-tag"
            autoComplete="off"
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
            onClick={handleAddTag}
            className="rounded-2xl border px-3 py-2 text-xs font-semibold uppercase tracking-[0.4em] transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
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
  )
}
