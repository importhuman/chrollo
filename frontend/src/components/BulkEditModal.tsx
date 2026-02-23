import { useMemo, useState } from 'react'
import type { BulkMetadataOperations, MetadataVocabularyResponse } from '../api'
import { FALLBACK_STATUSES, mergeOptions, normalizeEntries } from '../utils/metadata'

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
  const [addGenres, setAddGenres] = useState('')
  const [removeGenres, setRemoveGenres] = useState('')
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

  if (!isOpen) return null

  // Split comma-separated inputs, trim whitespace, and normalize duplicates for payload safety.
  const parseEntries = (value: string) =>
    normalizeEntries(value.split(',').map((item) => item.trim()))

  // Normalize incoming entries and resolve conflicts so add/remove actions never overlap.
  const buildOperations = (): BulkMetadataOperations => {
    const nextAddTags = parseEntries(addTags)
    const nextRemoveTags = parseEntries(removeTags)
    const nextAddGenres = parseEntries(addGenres)
    const nextRemoveGenres = parseEntries(removeGenres)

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
    setAddGenres('')
    setRemoveGenres('')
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
              htmlFor="bulk-add-genres"
              className="block text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Add genres
            </label>
            <input
              id="bulk-add-genres"
              aria-label="Add genres"
              value={addGenres}
              onChange={(event) => setAddGenres(event.target.value)}
              className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--message-background)',
                color: 'var(--text-primary)',
              }}
              placeholder="fiction, classics"
            />
          </div>

          <div>
            <label
              htmlFor="bulk-remove-genres"
              className="block text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Remove genres
            </label>
            <input
              id="bulk-remove-genres"
              aria-label="Remove genres"
              value={removeGenres}
              onChange={(event) => setRemoveGenres(event.target.value)}
              className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--message-background)',
                color: 'var(--text-primary)',
              }}
              placeholder="classic"
            />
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
