import type { DetectedBook, PendingDraft } from '../types'

type Props = {
  isOpen: boolean
  pendingDraft: PendingDraft | null
  isPersisting: boolean
  persistError: string | null
  onFieldChange: (index: number, field: 'title' | 'author', value: string) => void
  onRemove: (index: number) => void
  onSave: (books: DetectedBook[]) => Promise<void>
  onClose: () => void
}

export default function EditDraftModal({
  isOpen,
  pendingDraft,
  isPersisting,
  persistError,
  onFieldChange,
  onRemove,
  onSave,
  onClose,
}: Props) {
  if (!isOpen || !pendingDraft) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 backdrop-blur-md"
        style={{ backgroundColor: 'rgba(0, 0, 0, 0.8)' }}
        onClick={onClose}
      />

      <div
        className="relative flex max-h-[90vh] w-full max-w-2xl flex-col rounded-3xl border shadow-2xl"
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
              Review & Save
            </h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              Verify or edit the books detected by the assistant.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close review modal"
            className="p-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            style={{ color: 'var(--text-muted)' }}
          >
            ✕
          </button>
        </header>

        <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto p-6">
          {pendingDraft.books.length === 0 ? (
            <p className="py-10 text-center italic" style={{ color: 'var(--text-muted)' }}>
              All books removed.
            </p>
          ) : (
            pendingDraft.books.map((book, index) => (
              <div
                key={book.id ?? `${book.title ?? 'untitled'}-${book.author ?? 'unknown'}`}
                className="flex items-start gap-4 rounded-2xl border p-4"
                style={{
                  backgroundColor: 'var(--message-background)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                <div className="grid flex-1 grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-1">
                    <label
                      htmlFor={`title-${index}`}
                      className="text-[10px] font-bold uppercase tracking-widest"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Title
                    </label>
                    <input
                      id={`title-${index}`}
                      name={`title-${index}`}
                      autoComplete="off"
                      value={book.title || ''}
                      onChange={(e) => onFieldChange(index, 'title', e.target.value)}
                      className="w-full border-b bg-transparent py-1 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                      style={{
                        borderColor: 'var(--border-strong)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor={`author-${index}`}
                      className="text-[10px] font-bold uppercase tracking-widest"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Author
                    </label>
                    <input
                      id={`author-${index}`}
                      name={`author-${index}`}
                      autoComplete="off"
                      value={book.author || ''}
                      onChange={(e) => onFieldChange(index, 'author', e.target.value)}
                      className="w-full border-b bg-transparent py-1 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                      style={{
                        borderColor: 'var(--border-strong)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemove(index)}
                  aria-label={`Remove book ${index + 1}`}
                  className="tooltip-trigger mt-4 p-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                  style={{ color: 'var(--text-muted)' }}
                  data-tooltip="Remove book"
                >
                  🗑️
                </button>
              </div>
            ))
          )}
        </div>

        <footer
          className="flex flex-col gap-3 border-t p-6"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          {persistError && <p className="mb-2 text-center text-xs text-rose-400">{persistError}</p>}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isPersisting}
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
              onClick={() => onSave(pendingDraft.books)}
              disabled={isPersisting || pendingDraft.books.length === 0}
              className="flex-[2] rounded-2xl py-3 text-xs font-bold uppercase tracking-widest shadow-lg transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--hero-cta-text)',
                boxShadow: '0 4px 14px rgba(96, 165, 250, 0.2)',
              }}
            >
              {isPersisting ? 'Saving…' : 'Save to Library'}
            </button>
          </div>
        </footer>
      </div>
    </div>
  )
}
