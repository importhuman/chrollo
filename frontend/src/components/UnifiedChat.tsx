import { useEffect, useRef } from 'react'
import type { AssistantMessage, PendingDraft } from '../types'

type Props = {
  messages: AssistantMessage[]
  onScan: (message: string, files: File[]) => void
  isScanning: boolean
  scanError: string | null
  pendingDraft: PendingDraft | null
  onOpenEdits: () => void
  onSaveDraft: () => void
  onCancelDraft: () => void
  isPersisting: boolean
}

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

const inlineMarkdown = (value: string) => {
  const escaped = escapeHtml(value)
  return escaped
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/__(.+?)__/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/_(.+?)_/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/~~(.+?)~~/g, '<del>$1</del>')
}

const renderMarkdown = (value: string) => {
  if (!value) return ''

  const lines = value.split('\n')
  let html = ''
  let inList = false

  const flushList = () => {
    if (inList) {
      html += '</ul>'
      inList = false
    }
  }

  for (const rawLine of lines) {
    const line = rawLine.trim()

    if (line === '') {
      flushList()
      continue
    }

    const headingMatch = line.match(/^(#{1,6})\s+(.*)$/)
    if (headingMatch) {
      flushList()
      const level = Math.min(6, headingMatch[1].length)
      html += `<h${level}>${inlineMarkdown(headingMatch[2])}</h${level}>`
      continue
    }

    if (line.startsWith('- ')) {
      if (!inList) {
        html += '<ul class="chat-list">'
        inList = true
      }
      html += `<li>${inlineMarkdown(line.slice(2))}</li>`
      continue
    }

    flushList()
    html += `<p>${inlineMarkdown(line)}</p>`
  }

  flushList()
  return html
}

export default function UnifiedChat({
  messages,
  onScan,
  isScanning,
  scanError,
  pendingDraft,
  onOpenEdits,
  onSaveDraft,
  onCancelDraft,
  isPersisting,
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

  const messageContainerClass = `flex-1 w-full overflow-y-auto p-6 no-scrollbar ${messages.length > 0 ? 'space-y-8' : ''}`

  return (
    <section
      className="flex flex-col h-full w-full"
      style={{ backgroundColor: 'var(--chat-background)' }}
    >
      <div ref={scrollRef} className={messageContainerClass}>
        {messages.length === 0 ? (
          <div
            className="flex flex-col items-center justify-center text-center gap-4"
            style={{ minHeight: '220px' }}
          >
            <h2 className="text-3xl font-semibold" style={{ color: 'var(--chat-heading-color)' }}>
              How can I help you today?
            </h2>
            <p className="mt-4 max-w-md" style={{ color: 'var(--text-muted)' }}>
              Ask a question or upload a shelf photo to detect and index your library.
            </p>
          </div>
        ) : (
          messages.map((msg, idx) => (
            <div key={msg.id ?? `${msg.role}-${msg.content}`}>
              <div className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[80%] message-bubble ${msg.role === 'user' ? 'message-user' : 'message-assistant'}`}
                  dangerouslySetInnerHTML={{
                    __html: msg.content.trim().length > 0 ? renderMarkdown(msg.content) : '<p></p>',
                  }}
                />
              </div>
              {msg.role === 'assistant' && pendingDraft && idx === messages.length - 1 && (
                <div className="mt-6 border-t pt-4" style={{ borderColor: 'var(--border-strong)' }}>
                  <p
                    className="mb-2 text-xs uppercase tracking-widest"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Detected Books
                  </p>
                  <div
                    className="rounded-xl border p-3"
                    style={{
                      backgroundColor: 'var(--message-background)',
                      borderColor: 'var(--border-strong)',
                    }}
                  >
                    <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                      Found {pendingDraft.books.length} books
                    </p>
                    {pendingDraft.isVerified ? (
                      <div className="mt-3 flex flex-col gap-2">
                        {/* Offer review, quick save, and cancel once verification completes. */}
                        <button
                          type="button"
                          onClick={onOpenEdits}
                          className="w-full rounded-lg py-2 text-xs font-bold uppercase tracking-wider transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                          style={{
                            backgroundColor: 'var(--accent)',
                            color: 'var(--hero-cta-text)',
                          }}
                        >
                          Review & Save
                        </button>
                        <div className="grid gap-2 md:grid-cols-2">
                          <button
                            type="button"
                            onClick={onSaveDraft}
                            disabled={isPersisting}
                            className="w-full rounded-lg border py-2 text-[11px] font-semibold uppercase tracking-wider transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-60"
                            style={{
                              borderColor: 'var(--border-strong)',
                              color: 'var(--text-primary)',
                              backgroundColor: 'var(--card-background)',
                            }}
                          >
                            Save to Library
                          </button>
                          <button
                            type="button"
                            onClick={onCancelDraft}
                            disabled={isPersisting}
                            className="w-full rounded-lg border py-2 text-[11px] font-semibold uppercase tracking-wider transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-60"
                            style={{
                              borderColor: 'var(--danger-border)',
                              color: 'var(--danger-text)',
                              backgroundColor: 'var(--danger-background)',
                            }}
                          >
                            Cancel Draft
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-3 text-xs" style={{ color: 'var(--text-muted)' }}>
                        Waiting for verification to complete...
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))
        )}
        {isScanning && (
          <div className="flex justify-start">
            <div
              className="flex items-center gap-3 rounded-2xl p-4"
              aria-live="polite"
              style={{ backgroundColor: 'var(--message-background)' }}
            >
              <div className="flex gap-1">
                <div
                  className="h-1.5 w-1.5 rounded-full animate-bounce [animation-delay:-0.3s]"
                  style={{ backgroundColor: 'var(--accent)' }}
                ></div>
                <div
                  className="h-1.5 w-1.5 rounded-full animate-bounce [animation-delay:-0.15s]"
                  style={{ backgroundColor: 'var(--accent)' }}
                ></div>
                <div
                  className="h-1.5 w-1.5 rounded-full animate-bounce"
                  style={{ backgroundColor: 'var(--accent)' }}
                ></div>
              </div>
              <span
                className="text-xs font-semibold uppercase tracking-widest"
                style={{ color: 'var(--text-muted)' }}
              >
                Assistant is thinking
              </span>
            </div>
          </div>
        )}
        {scanError && (
          <div className="flex justify-center py-4" aria-live="polite">
            <div
              className="flex items-center gap-3 rounded-2xl border px-6 py-3 text-sm shadow-lg"
              style={{
                backgroundColor: 'var(--danger-background)',
                borderColor: 'var(--danger-border)',
                color: 'var(--danger-text)',
                boxShadow: '0 16px 30px rgba(127, 29, 29, 0.2)',
              }}
            >
              <span className="text-lg">⚠️</span>
              <span>{scanError}</span>
            </div>
          </div>
        )}
      </div>

      <div className="border-t p-6" style={{ borderColor: 'var(--border-strong)' }}>
        <form onSubmit={handleSubmit} className="relative w-full">
          <textarea
            ref={inputRef}
            aria-label="Prompt input"
            name="prompt"
            autoComplete="off"
            spellCheck={false}
            placeholder="Ask a question or scan a shelf"
            className="no-scrollbar h-14 w-full resize-none rounded-3xl border p-4 pr-32 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            style={{
              backgroundColor: 'var(--message-background)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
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
              className="tooltip-trigger cursor-pointer rounded-full p-2 transition"
              style={{ color: 'var(--text-muted)' }}
              data-tooltip="Attach images"
            >
              📎
            </label>
            <button
              type="submit"
              aria-label="Send message"
              disabled={isScanning}
              className="rounded-full p-2 shadow-lg transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--hero-cta-text)',
              }}
            >
              →
            </button>
          </div>
        </form>
        <p className="mt-3 text-xs" style={{ color: 'var(--text-muted)' }}>
          Text-only prompts are supported—send a question whenever you like.
        </p>
      </div>
    </section>
  )
}
