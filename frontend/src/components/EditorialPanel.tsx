import type { PendingDraft } from '../types'

type Props = {
  pendingDraft: PendingDraft | null
  onNewConversation: () => void
}

export default function EditorialPanel({ pendingDraft, onNewConversation }: Props) {
  const bookCount = pendingDraft?.books.length ?? 0

  return (
    <article className="relative flex h-full flex-col overflow-hidden px-6 pb-8 pt-10 text-slate-100">
      <div className="absolute inset-0" style={{ backgroundImage: 'var(--panel-gradient)' }} />
      <div className="relative z-10 flex flex-1 flex-col gap-6">
        <div>
          <p className="text-[10px] uppercase tracking-[0.5em] text-slate-200/70">Chrollo / Library Guard</p>
          <h1 className="mt-4 text-4xl font-semibold leading-tight text-white">Current Bookshelf</h1>
          <p className="mt-3 text-sm text-slate-200/80 leading-relaxed">
            Upload shelves or attach images, ask the agent to inspect them, and review the draft before publishing the
            latest detections.
          </p>
        </div>

        <div className="grid gap-3 text-[12px] uppercase tracking-[0.3em]">
          <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
            <p className="text-sm font-semibold text-white">Agentic Chat</p>
            <p className="mt-1 text-[10px] leading-relaxed text-slate-200/70">
              Draft mode only — detections stay local until you review them.
            </p>
          </div>
          <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
            <p className="text-sm font-semibold text-white">Detected Books</p>
            <p className="mt-1 text-[10px] leading-relaxed text-slate-200/70">
              {bookCount > 0 ? `${bookCount} ready for review.` : 'No pending drafts yet — scan a shelf.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onNewConversation}
            className="rounded-full border border-white/40 bg-white/90 px-4 py-2 text-xs font-semibold uppercase tracking-[0.4em] text-slate-900 transition hover:border-white"
          >
            Scan a shelf
          </button>
          <button
            type="button"
            onClick={onNewConversation}
            className="rounded-full border border-white/30 px-4 py-2 text-xs font-semibold uppercase tracking-[0.4em] text-white transition hover:border-white"
          >
            Attach image
          </button>
        </div>
      </div>

      <div className="pointer-events-none absolute -right-6 top-10 h-32 w-32 rounded-full bg-gradient-to-br from-white/40 to-transparent blur-3xl" />
      <div className="pointer-events-none absolute -bottom-8 left-10 h-24 w-24 rounded-full bg-gradient-to-tr from-sky-400/30 to-transparent blur-3xl" />
    </article>
  )
}
