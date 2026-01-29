import type { DetectedBook, PendingDraft } from '../types'

// `ReviewDraftPanel` renders either the draft placeholder or a list of editable books plus
// persist/skip actions. It keeps the review-specific UX inside a dedicated component so the
// scan form and bookshelf remain separated.
type Props = {
  pendingDraft: PendingDraft
  isPersisting: boolean
  persistError: string | null
  onFieldChange: (index: number, field: 'title' | 'author', value: string) => void
  onPersist: (books: DetectedBook[]) => Promise<void>
  onSkip: () => Promise<void>
}

export default function ReviewDraftPanel({
  pendingDraft,
  isPersisting,
  persistError,
  onFieldChange,
  onPersist,
  onSkip,
}: Props) {
  return (
    <section
      aria-live="polite"
      className="rounded-3xl border border-slate-800 bg-slate-900/60 p-6 shadow-lg shadow-slate-950/40"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-slate-100">Review draft</h2>
        <p className="text-sm text-slate-400">Draft ID {pendingDraft.draftId}</p>
      </div>

      {pendingDraft.books.length === 0 ? (
        <p className="mt-3 text-sm text-slate-400">
          No books were detected in that image. Try another shot to populate the list.
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          {pendingDraft.books.map((book, index) => (
            <article
              key={`${pendingDraft.draftId}-${index}`}
              className="rounded-2xl border border-slate-800 bg-slate-950/50 p-4"
            >
              <div className="space-y-4">
                <label className="block space-y-1 text-xs uppercase tracking-[0.3em] text-slate-400">
                  <span>Title</span>
                  <input
                    aria-label={`Title for book ${index + 1}`}
                    value={book.title ?? ''}
                    onChange={(event) => onFieldChange(index, 'title', event.target.value)}
                    className="w-full rounded-2xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-sm text-slate-50 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  />
                </label>
                <label className="block space-y-1 text-xs uppercase tracking-[0.3em] text-slate-400">
                  <span>Author</span>
                  <input
                    aria-label={`Author for book ${index + 1}`}
                    value={book.author ?? ''}
                    onChange={(event) => onFieldChange(index, 'author', event.target.value)}
                    className="w-full rounded-2xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-sm text-slate-50 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  />
                </label>
              </div>
            </article>
          ))}
          {/* Action buttons that persist the reviewed list or skip straight to persistence. */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onPersist(pendingDraft.books)}
              disabled={isPersisting}
              className="inline-flex items-center justify-center rounded-2xl border border-sky-500/40 bg-sky-500 px-6 py-3 text-sm font-semibold uppercase tracking-[0.3em] text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              Persist
            </button>
            <button
              type="button"
              onClick={onSkip}
              disabled={isPersisting}
              className="inline-flex items-center justify-center rounded-2xl border border-slate-700 bg-slate-900/70 px-6 py-3 text-sm font-semibold uppercase tracking-[0.3em] text-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Skip review &amp; persist
            </button>
          </div>
          {persistError && (
            <p className="mt-2 text-sm text-rose-400" role="status">
              {persistError}
            </p>
          )}
        </div>
      )}
    </section>
  )
}
