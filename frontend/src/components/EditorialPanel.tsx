import type { PendingDraft } from '../types'

type Props = {
  pendingDraft: PendingDraft | null
  onNewConversation: () => void
}

export default function EditorialPanel({ pendingDraft, onNewConversation }: Props) {
  const bookCount = pendingDraft?.books.length ?? 0

  return (
    <article className="editorial-panel relative flex h-full flex-col overflow-hidden px-6 pb-8 pt-10">
      <div className="absolute inset-0" style={{ backgroundImage: 'var(--panel-gradient)' }} />
      <div className="relative z-10 flex flex-1 flex-col gap-6">
        <div>
          <p className="hero-subtitle">Chrollo / Library Guard</p>
          <h1 className="hero-heading">Current Bookshelf</h1>
          <p className="hero-description">
            Upload shelves or attach images, ask the agent to inspect them, and review the draft before publishing the
            latest detections.
          </p>
        </div>

        <div className="grid gap-3 text-[12px] uppercase tracking-[0.3em]">
          <div className="hero-highlight-card">
            <p className="hero-highlight-title">Agentic Chat</p>
            <p className="hero-highlight-copy">Draft mode only — detections stay local until you review them.</p>
          </div>
          <div className="hero-highlight-card">
            <p className="hero-highlight-title">Detected Books</p>
            <p className="hero-highlight-copy">
              {bookCount > 0 ? `${bookCount} ready for review.` : 'No pending drafts yet — scan a shelf.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={onNewConversation} className="hero-cta-primary">
            Scan a shelf
          </button>
          <button type="button" onClick={onNewConversation} className="hero-cta-ghost">
            Attach image
          </button>
        </div>
      </div>

      <div className="pointer-events-none absolute -right-6 top-10 h-32 w-32 rounded-full bg-gradient-to-br from-white/40 to-transparent blur-3xl" />
      <div className="pointer-events-none absolute -bottom-8 left-10 h-24 w-24 rounded-full bg-gradient-to-tr from-sky-400/30 to-transparent blur-3xl" />
    </article>
  )
}
