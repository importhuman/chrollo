import type { LoadStatus } from '../types'

type Book = {
  id?: number
  title: string
  author: string
  status?: string
}

type Props = {
  books: Book[]
  status: LoadStatus
  error: string | null
}

export default function LibraryList({ books, status, error }: Props) {
  return (
    <section className="flex flex-col h-full bg-slate-950 border-l border-slate-900">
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
          {books.map((book, idx) => (
            <div
              key={book.id || idx}
              className="group bg-slate-900/40 border border-slate-800/50 rounded-2xl p-4 hover:border-slate-700 transition"
            >
              <h3 className="text-sm font-medium text-slate-200 line-clamp-1">{book.title}</h3>
              <p className="text-xs text-slate-500 mt-1">{book.author}</p>
              {book.status && (
                <span className="inline-block mt-2 text-[10px] uppercase tracking-tighter font-bold text-sky-500/80">
                  {book.status}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
