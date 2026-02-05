import type { BookRow } from '../api'
import type { LoadStatus } from '../types'

type Props = {
  books: BookRow[]
  status: LoadStatus
  error: string | null
}

export default function LibraryList({ books, status, error }: Props) {
  return (
    <section
      className="flex flex-col h-full border-l border-white/10"
      style={{
        backgroundColor: 'var(--card-background)',
        borderColor: 'var(--border-strong)',
      }}
    >
      <div className="p-6">
        <h2 className="text-xl font-semibold text-slate-100 flex items-center gap-2">
          <span>📚</span> Library
        </h2>
        <p className="text-xs text-slate-500 mt-1 uppercase tracking-widest">
          {books.length} items total
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-4 no-scrollbar">
        {status === 'loading' && (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 bg-slate-900 animate-pulse rounded-2xl" />
            ))}
          </div>
        )}

        {status === 'error' && (
          <div className="bg-rose-500/10 border border-rose-500/50 rounded-2xl p-4 text-rose-400 text-sm">
            {error || 'Failed to load library'}
          </div>
        )}

        {status === 'loaded' && books.length === 0 && (
          <div className="text-center py-20 text-slate-600">
            <p className="text-4xl mb-4">📭</p>
            <p className="text-sm">Your library is empty. Scan a shelf to get started!</p>
          </div>
        )}

        <div className="grid gap-3">
          {books.map((book, idx) => {
            const metadata = book.metadata ?? {}
            const statusLabel = typeof metadata.status === 'string' ? metadata.status : undefined
            const tags = Array.isArray(metadata.tags) ? metadata.tags : []

            return (
              <div
                key={book.id || idx}
                className="group bg-slate-900/40 border border-slate-800/50 rounded-2xl p-4 hover:border-slate-700 transition"
              >
                <h3 className="text-sm font-medium text-slate-200 line-clamp-1">{book.title}</h3>
                <p className="text-xs text-slate-500 mt-1">{book.author}</p>
                {statusLabel && (
                  <span className="inline-block mt-2 text-[10px] uppercase tracking-tighter font-bold text-sky-500/80">
                    {statusLabel}
                  </span>
                )}
                {tags.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-3">
                    {tags.map((tag) => (
                      <span
                        key={tag}
                        className="text-[10px] text-slate-400 uppercase bg-slate-900/60 border border-slate-800 rounded-full px-2 py-1"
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
