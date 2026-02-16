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

export default function LibraryList({ books, status, error, layout, onLayoutChange }: Props) {
  // Library controls stay visible in unified and dedicated library views.
  const resolvedLayout = layout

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

            return (
              <div
                key={book.id || idx}
                className="group rounded-2xl border p-4 transition"
                style={{
                  backgroundColor: 'var(--message-background)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                <h3
                  className="line-clamp-1 text-sm font-medium"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {book.title}
                </h3>
                <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  {book.author}
                </p>
                {statusLabel && (
                  <span
                    className="mt-2 inline-block text-[10px] font-bold uppercase tracking-tighter"
                    style={{
                      color: `var(--status-${statusLabel.toLowerCase().replace(/ /g, '-')})`,
                    }}
                  >
                    {statusLabel}
                  </span>
                )}
                {tags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border px-2 py-1 text-[10px] uppercase"
                        style={{
                          color: 'var(--text-muted)',
                          backgroundColor: 'var(--card-background)',
                          borderColor: 'var(--border-strong)',
                        }}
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
