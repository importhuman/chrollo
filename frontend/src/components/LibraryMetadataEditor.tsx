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
            const active = isValueActive(metadata.genres, genre)
            return (
              <button
                key={genre}
                type="button"
                onClick={() => handleToggleGenre(genre)}
                aria-pressed={active}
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
            value={genreInput}
            onChange={(event) => setGenreInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                handleAddGenre()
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
            onClick={handleAddGenre}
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
              className="rounded-full border px-3 py-1 text-[10px] uppercase"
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
  )
}
