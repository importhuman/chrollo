import type { BookRow } from '../api'
import type { LoadStatus } from '../types'

// `CurrentBooks` is the right-hand list that shows the persisted bookshelf. It is fed the
// latest `books`, their `status`, and an optional `error` so it can switch between empty,
// loading, error, and populated states without carrying extra logic.
type Props = {
  books: BookRow[]
  status: LoadStatus
  error?: string
}

export default function CurrentBooks({ books, status, error }: Props) {
  return (
    <section className="space-y-4">
      {status === 'loading' && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 text-slate-300">
          Loading the latest books...
        </div>
      )}
      {status === 'error' && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-6 text-rose-200">
          {error ?? 'Something went wrong while fetching the books list.'}
        </div>
      )}
      {status === 'loaded' && books.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/70 p-6 text-slate-400">
          No books have been persisted yet. Upload an image and publish a draft to see the first entry.
        </div>
      )}
      {status !== 'loading' && books.length > 0 && (
        <div className="grid gap-5">
          {books.map((book) => (
            <article
              key={`${book.id}-${book.detection_id}`}
              className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-lg shadow-slate-950/40"
            >
              <p className="text-xs uppercase tracking-[0.3em] text-slate-500">
                Detection #{book.detection_id}
              </p>
              <h2 className="mt-2 text-2xl font-semibold text-slate-50">
                {book.title || 'Untitled'}
              </h2>
              <p className="text-lg text-slate-300">{book.author || 'Unknown author'}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
