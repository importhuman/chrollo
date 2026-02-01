import type { AssistantMessage, AssistantToolLog, DetectedBook } from '../types'

type Props = {
  messages: AssistantMessage[]
  books: DetectedBook[]
  toolLogs: AssistantToolLog[]
  pendingDraftId: string | null
  onOpenEdits: () => void
}

export default function AssistantChat({
  messages,
  books,
  toolLogs,
  pendingDraftId,
  onOpenEdits,
}: Props) {
  return (
    <section className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6 shadow-lg shadow-slate-950/40">
      <header className="mb-4 flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.4em] text-slate-500">Assistant</p>
          <h2 className="text-2xl font-semibold text-slate-100">Assistant chat</h2>
        </div>
        <button
          type="button"
          onClick={onOpenEdits}
          className="rounded-2xl border border-slate-700 px-3 py-1 text-xs font-semibold uppercase tracking-[0.3em] text-slate-200 transition hover:border-slate-500"
        >
          Review edits
        </button>
      </header>

      <div className="space-y-3">
        {messages.length === 0 ? (
          <p className="text-sm text-slate-400">No messages yet. Run a scan to start the chat.</p>
        ) : (
          messages.map((message, index) => (
            <article
              key={`${message.role}-${index}`}
              className="rounded-2xl border border-slate-800 bg-slate-950/50 p-4 text-sm leading-relaxed text-slate-200"
            >
              <p className="text-xs uppercase tracking-[0.3em] text-slate-500">
                {message.role}
              </p>
              <p>{message.content}</p>
            </article>
          ))
        )}
      </div>

      <div className="mt-6 space-y-3">
        <p className="text-xs uppercase tracking-[0.3em] text-slate-500">Draft</p>
        {pendingDraftId ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 text-sm text-slate-300">
            <p>Draft ID {pendingDraftId}</p>
            <p className="text-slate-500">Books suggested:</p>
            <ul className="mt-2 space-y-1 text-sm">
              {books.map((book, index) => (
                <li key={`${book.title}-${index}`}>
                  {book.title || 'Untitled'} — {book.author || 'Unknown author'}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-sm text-slate-400">No draft yet.</p>
        )}
      </div>

      {toolLogs.length > 0 && (
        <div className="mt-6 space-y-2">
          <p className="text-xs uppercase tracking-[0.3em] text-slate-500">Tool logs</p>
          {toolLogs.map((log, index) => (
            <div
              key={`${log.tool}-${index}`}
              className="rounded-2xl border border-slate-800 bg-slate-950/50 p-3 text-xs text-slate-400"
            >
              <p className="font-semibold text-slate-200">{log.tool}</p>
              <p className="text-slate-400">Image: {log.image ?? 'unknown'}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
