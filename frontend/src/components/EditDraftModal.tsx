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
      {/* Backdrop */}
      <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-md" onClick={onClose} />

      {/* Modal */}
      <div className="relative w-full max-w-2xl bg-slate-900 rounded-3xl shadow-2xl border border-slate-800 flex flex-col max-h-[90vh]">
        <header className="p-6 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-slate-100">Review & Save</h2>
            <p className="text-xs text-slate-500 mt-1">
              Verify or edit the books detected by the assistant.
            </p>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-100 transition p-2">
            ✕
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-6 space-y-4 no-scrollbar">
          {pendingDraft.books.length === 0 ? (
            <p className="text-center py-10 text-slate-500 italic">All books removed.</p>
          ) : (
            pendingDraft.books.map((book, index) => (
              <div
                key={index}
                className="flex items-start gap-4 bg-slate-950/40 border border-slate-800 rounded-2xl p-4"
              >
                <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label
                      htmlFor={`title-${index}`}
                      className="text-[10px] uppercase tracking-widest text-slate-500 font-bold"
                    >
                      Title
                    </label>
                    <input
                      id={`title-${index}`}
                      value={book.title || ''}
                      onChange={(e) => onFieldChange(index, 'title', e.target.value)}
                      className="w-full bg-transparent border-b border-slate-800 text-sm py-1 focus:outline-none focus:border-sky-500 transition"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor={`author-${index}`}
                      className="text-[10px] uppercase tracking-widest text-slate-500 font-bold"
                    >
                      Author
                    </label>
                    <input
                      id={`author-${index}`}
                      value={book.author || ''}
                      onChange={(e) => onFieldChange(index, 'author', e.target.value)}
                      className="w-full bg-transparent border-b border-slate-800 text-sm py-1 focus:outline-none focus:border-sky-500 transition"
                    />
                  </div>
                </div>
                <button
                  onClick={() => onRemove(index)}
                  className="mt-4 p-2 text-slate-600 hover:text-rose-500 transition"
                  title="Remove book"
                >
                  🗑️
                </button>
              </div>
            ))
          )}
        </div>

        <footer className="p-6 border-t border-slate-800 flex flex-col gap-3">
          {persistError && <p className="text-rose-400 text-xs text-center mb-2">{persistError}</p>}
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              disabled={isPersisting}
              className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-100 py-3 rounded-2xl font-bold uppercase tracking-widest text-xs transition"
            >
              Cancel
            </button>
            <button
              onClick={() => onSave(pendingDraft.books)}
              disabled={isPersisting || pendingDraft.books.length === 0}
              className="flex-[2] bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-white py-3 rounded-2xl font-bold uppercase tracking-widest text-xs transition shadow-lg shadow-sky-500/20"
            >
              {isPersisting ? 'Saving...' : 'Save to Library'}
            </button>
          </div>
        </footer>
      </div>
    </div>
  )
}
