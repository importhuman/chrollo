import { useState } from 'react'
import type { BookRow } from '../api'
import type { BookMetadata, LoadStatus } from '../types'

type LibraryLayout = 'grid' | 'list'

type Props = {
  books: BookRow[]
  status: LoadStatus
  error: string | null
  layout: LibraryLayout
  onLayoutChange: (layout: LibraryLayout) => void
}

export default function LibraryGrid({ books, status, error, layout, onLayoutChange }: Props) {
  const [failedCovers, setFailedCovers] = useState<Set<string>>(new Set())

  const handleCoverError = (isbn: string) => {
    setFailedCovers((prev) => new Set(prev).add(isbn))
  }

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

            return (
              <article
                key={book.id || idx}
                className="group rounded-2xl border p-3 transition"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--message-background)',
                }}
              >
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
                <div className="mt-3 space-y-1">
                  <h3
                    className="line-clamp-2 text-sm font-semibold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {book.title}
                  </h3>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {book.author}
                  </p>
                </div>
                {(statusLabel || tags.length > 0 || genres.length > 0) && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {statusLabel && (
                      <span
                        className="rounded-full border px-2 py-1 text-[10px] font-semibold uppercase"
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
                        className="rounded-full border px-2 py-1 text-[10px] font-semibold uppercase"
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
                        className="rounded-full border px-2 py-1 text-[10px] font-semibold uppercase"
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
                        className="rounded-full border px-2 py-1 text-[10px] font-semibold uppercase"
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
                        className="rounded-full border px-2 py-1 text-[10px] font-semibold uppercase"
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
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
