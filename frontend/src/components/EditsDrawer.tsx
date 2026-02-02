import type { DetectedBook, PendingDraft } from '../types'

type Props = {
  isOpen: boolean
  pendingDraft: PendingDraft | null
  isPersisting: boolean
  persistError: string | null
  onFieldChange: (index: number, field: 'title' | 'author', value: string) => void
  onPersist: (books: DetectedBook[]) => Promise<void>
  onSkip: () => Promise<void>
  onClose: () => void
}

export default function EditsDrawer({
  isOpen,
  pendingDraft,
  isPersisting,
  persistError,
  onFieldChange,
  onPersist,
  onSkip,
  onClose,
}: Props) {
  if (!isOpen || !pendingDraft) {
    return null
  }

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-end">
      <div
        className="h-full w-full bg-gradient-to-b from-slate-950/60 to-transparent backdrop-blur md:w-[480px]"
        role="presentation"
        onClick={onClose}
      />
      <aside className="z-40 h-full w-full max-w-md rounded-tl-3xl bg-slate-900/95 p-6 shadow-2xl shadow-slate-950 md:w-[480px]">
        <header className="flex items-center justify-between">
          <h3 className="text-xl font-semibold text-slate-100">Assistant edits</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-sm font-medium text-slate-400 hover:text-slate-200"
          >
            Close
          </button>
        </header>

        <p className="mt-2 text-sm text-slate-400">
          Tweak titles/authors before persisting the assistant suggestion.
        </p>

        {pendingDraft.books.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">No books to edit yet.</p>
        ) : (
          <div className="mt-4 space-y-4">
            {pendingDraft.books.map((book, index) => (
              <article
                key={`${pendingDraft.draftId}-${index}`}
                className="rounded-2xl border border-slate-800 bg-slate-950/50 p-4"
              >
                <div className="space-y-3">
                  <label className="block space-y-1 text-xs uppercase tracking-[0.3em] text-slate-400">
                    <span>Title</span>
                    <input
                      aria-label={`Title for book ${index + 1}`}
                      value={book.title ?? ''}
                      onChange={(event) => onFieldChange(index, 'title', event.target.value)}
                      className="w-full rounded-2xl border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm text-slate-50 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                    />
                  </label>
                  <label className="block space-y-1 text-xs uppercase tracking-[0.3em] text-slate-400">
                    <span>Author</span>
                    <input
                      aria-label={`Author for book ${index + 1}`}
                      value={book.author ?? ''}
                      onChange={(event) => onFieldChange(index, 'author', event.target.value)}
                      className="w-full rounded-2xl border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm text-slate-50 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                    />
                  </label>
                </div>
              </article>
            ))}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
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
          <p className="mt-3 text-sm text-rose-400" role="status">
            {persistError}
          </p>
        )}
      </aside>
    </div>
  )
}
