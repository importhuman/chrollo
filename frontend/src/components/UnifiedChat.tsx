import { useEffect, useRef } from 'react'
import type { AssistantMessage, PendingDraft } from '../types'

type Props = {
  messages: AssistantMessage[]
  onScan: (message: string, files: File[]) => void
  isScanning: boolean
  scanError: string | null
  pendingDraft: PendingDraft | null
  onOpenEdits: () => void
}

export default function UnifiedChat({
  messages,
  onScan,
  isScanning,
  scanError,
  pendingDraft,
  onOpenEdits,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (scrollRef.current && typeof scrollRef.current.scrollTo === 'function') {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: 'smooth',
      })
    }
  }, [messages, isScanning])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!inputRef.current) return
    const content = inputRef.current.value.trim()
    const files = fileInputRef.current?.files ? Array.from(fileInputRef.current.files) : []

    if (!content && files.length === 0) return

    onScan(content, files)

    // Clear inputs immediately for better UX
    inputRef.current.value = ''
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  return (
    <section className="flex flex-col h-full" style={{ backgroundColor: 'var(--card-background)' }}>
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-8 no-scrollbar">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <h2 className="text-3xl font-semibold" style={{ color: 'var(--chat-heading-color)' }}>
              How can I help you today?
            </h2>
            <p className="mt-4 max-w-md" style={{ color: 'var(--text-muted)' }}>
              Ask a question or upload a shelf photo to detect and index your library.
            </p>
          </div>
        ) : (
          messages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[80%] rounded-2xl p-4 ${msg.role === 'user'
                    ? 'bg-slate-800 text-slate-100'
                    : 'bg-transparent text-slate-300'
                  }`}
              >
                <div className="prose prose-invert text-sm leading-relaxed">{msg.content}</div>
                {msg.role === 'assistant' && pendingDraft && idx === messages.length - 1 && (
                  <div className="mt-6 border-t border-slate-800 pt-4">
                    <p className="text-xs uppercase tracking-widest text-slate-500 mb-2">
                      Detected Books
                    </p>
                    <div className="bg-slate-900/50 rounded-xl p-3 border border-slate-800">
                      <p className="text-sm font-medium">Found {pendingDraft.books.length} books</p>
                      <button
                        onClick={onOpenEdits}
                        className="mt-3 w-full bg-sky-500 hover:bg-sky-400 text-slate-100 text-xs font-bold py-2 rounded-lg uppercase tracking-wider transition"
                      >
                        Review & Save
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
        {isScanning && (
          <div className="flex justify-start">
            <div className="bg-slate-900/50 rounded-2xl p-4 flex items-center gap-3">
              <div className="flex gap-1">
                <div className="w-1.5 h-1.5 bg-sky-500 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                <div className="w-1.5 h-1.5 bg-sky-500 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                <div className="w-1.5 h-1.5 bg-sky-500 rounded-full animate-bounce"></div>
              </div>
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-widest">
                Assistant is thinking
              </span>
            </div>
          </div>
        )}
        {scanError && (
          <div className="flex justify-center py-4">
            <div className="bg-rose-500/10 border border-rose-500/20 rounded-2xl px-6 py-3 text-rose-400 text-sm flex items-center gap-3 shadow-lg shadow-rose-950/20">
              <span className="text-lg">⚠️</span>
              <span>{scanError}</span>
            </div>
          </div>
        )}
      </div>

      <div className="p-6 border-t border-slate-900">
        <form onSubmit={handleSubmit} className="relative w-full">
          <textarea
            ref={inputRef}
            placeholder="Ask a question or scan a shelf"
            className="w-full bg-slate-900 border border-slate-800 rounded-3xl p-4 pr-32 text-sm text-slate-100 focus:outline-none focus:border-sky-500/50 transition resize-none h-14 no-scrollbar"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                handleSubmit(e)
              }
            }}
          />
          <div className="absolute right-3 bottom-3 flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*"
              className="sr-only"
              id="file-upload"
              aria-label="Attach images"
            />
            <label
              htmlFor="file-upload"
              className="p-2 text-slate-400 hover:text-slate-100 cursor-pointer transition rounded-full hover:bg-slate-800"
              title="Attach images"
            >
              📎
            </label>
            <button
              type="submit"
              disabled={isScanning}
              className="bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-white p-2 rounded-full transition shadow-lg shadow-sky-500/20"
            >
              <span className="block transform rotate-[-45deg] translate-y-[-1px] translate-x-[1px]">
                ✈️
              </span>
            </button>
          </div>
        </form>
        <p className="mt-3 text-xs text-slate-400">
          Text-only prompts are supported—send a question whenever you like.
        </p>
      </div>
    </section>
  )
}
