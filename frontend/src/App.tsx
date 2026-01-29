import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { fetchBooks } from './api'
import type { BookRow } from './api'
import './App.css'

type LoadStatus = 'loading' | 'loaded' | 'error'

type DetectedBook = {
  title?: string
  author?: string
}

type PendingDraft = {
  draftId: string
  books: DetectedBook[]
  originalBooks: DetectedBook[]
}

function App() {
  const [books, setBooks] = useState<BookRow[]>([])
  const [status, setStatus] = useState<LoadStatus>('loading')
  const [error, setError] = useState<string>()
  const [message, setMessage] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [pendingDraft, setPendingDraft] = useState<PendingDraft | null>(null)
  const [scanError, setScanError] = useState<string | null>(null)
  const [isScanning, setIsScanning] = useState(false)
  const [isPersisting, setIsPersisting] = useState(false)
  const [persistError, setPersistError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const loadBooks = useCallback(async () => {
    setStatus('loading')
    setError(undefined)
    try {
      const payload = await fetchBooks()
      setBooks(payload)
      setStatus('loaded')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load books')
      setStatus('error')
    }
  }, [])

  useEffect(() => {
    loadBooks()
  }, [loadBooks])

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files
    setSelectedFile(fileList?.[0] ?? null)
  }

  const handleScan = async () => {
    if (!selectedFile) {
      setScanError('Attach an image before scanning.')
      return
    }

    setIsScanning(true)
    setScanError(null)

    try {
      const formData = new FormData()
      formData.append('message', message)
      formData.append('image', selectedFile)

      const response = await fetch('/api/chat', {
        method: 'POST',
        body: formData,
      })

      if (!response.ok) {
        throw new Error('Unable to start the scan.')
      }

      const payload = (await response.json()) as { draft_id: string; books?: DetectedBook[] }
      const normalizedBooks = (payload.books ?? []).map((book) => ({ ...book }))

      setPendingDraft({
        draftId: payload.draft_id,
        books: normalizedBooks,
        originalBooks: normalizedBooks.map((book) => ({ ...book })),
      })
      setPersistError(null)
      setMessage('')
      setSelectedFile(null)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    } catch (cause) {
      setScanError(cause instanceof Error ? cause.message : 'Scan failed')
    } finally {
      setIsScanning(false)
    }
  }

  const updateDraftBookField = (index: number, field: 'title' | 'author', value: string) => {
    setPendingDraft((current) => {
      if (!current) {
        return current
      }

      const updatedBooks = current.books.map((book, bookIndex) =>
        bookIndex === index ? { ...book, [field]: value } : book,
      )

      return { ...current, books: updatedBooks }
    })
  }

  const persistDraft = async (booksToPersist: DetectedBook[]) => {
    if (!pendingDraft) {
      return
    }

    setIsPersisting(true)
    setPersistError(null)

    try {
      const response = await fetch(`/api/drafts/${pendingDraft.draftId}/persist`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ books: booksToPersist }),
      })

      if (!response.ok) {
        throw new Error('Unable to persist the draft.')
      }

      await response.json()
      await loadBooks()
      setPendingDraft(null)
    } catch (cause) {
      setPersistError(cause instanceof Error ? cause.message : 'Unable to persist the draft.')
    } finally {
      setIsPersisting(false)
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-50">
      <div className="relative isolate overflow-hidden px-4 py-12 sm:py-16">
        <div className="mx-auto flex max-w-6xl flex-col gap-10">
          <header className="space-y-3">
            <p className="text-xs uppercase tracking-[0.4em] text-slate-400">
              chrollo • library guard
            </p>
            <h1 className="text-4xl font-semibold text-slate-100 sm:text-5xl">Current Bookshelf</h1>
            <p className="max-w-2xl text-lg text-slate-300">
              Upload shelves or attach images, ask the agent to inspect them, and review the draft
              before publishing the latest detections.
            </p>
          </header>

          <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
            <div className="space-y-6">
              <section className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6 shadow-lg shadow-slate-950/40">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs uppercase tracking-[0.3em] text-slate-500">Agentic Chat</p>
                    <h2 className="mt-2 text-2xl font-semibold text-slate-100">Scan a shelf</h2>
                  </div>
                  <p className="text-sm text-slate-400">
                    Draft mode only — detections stay local until you review them.
                  </p>
                </div>

                <div className="mt-6 space-y-4">
                  <label className="block space-y-2 text-sm text-slate-300">
                    <span>Message (optional)</span>
                    <textarea
                      aria-label="Message"
                      value={message}
                      onChange={(event) => setMessage(event.target.value)}
                      placeholder="Describe how to interpret the image..."
                      className="w-full rounded-2xl border border-slate-800 bg-slate-950/60 p-3 text-base text-slate-50 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                      rows={3}
                    />
                  </label>

                  <label className="block space-y-2 text-sm text-slate-300">
                    <span>Attach image</span>
                    <input
                      ref={fileInputRef}
                      aria-label="Attach image"
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="w-full cursor-pointer rounded-2xl border border-dashed border-slate-700 bg-slate-950/60 px-3 py-2 text-base text-slate-200 file:rounded-full file:border-none file:bg-slate-800 file:px-3 file:py-1 file:text-sm file:text-slate-100"
                    />
                  </label>

                  <p className="text-sm text-slate-400">
                    {selectedFile ? `Attached: ${selectedFile.name}` : 'No image attached yet.'}
                  </p>
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleScan}
                    disabled={isScanning || !selectedFile}
                    className="inline-flex items-center justify-center rounded-2xl border border-sky-500/40 bg-sky-500 px-6 py-3 text-sm font-semibold uppercase tracking-[0.3em] text-white transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {isScanning ? 'Scanning…' : 'Scan shelf'}
                  </button>
                  {scanError && (
                    <p className="text-sm text-rose-400" role="status">
                      {scanError}
                    </p>
                  )}
                </div>
              </section>

              {pendingDraft ? (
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
                                onChange={(event) => updateDraftBookField(index, 'title', event.target.value)}
                                className="w-full rounded-2xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-sm text-slate-50 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                              />
                            </label>
                            <label className="block space-y-1 text-xs uppercase tracking-[0.3em] text-slate-400">
                              <span>Author</span>
                              <input
                                aria-label={`Author for book ${index + 1}`}
                                value={book.author ?? ''}
                                onChange={(event) => updateDraftBookField(index, 'author', event.target.value)}
                                className="w-full rounded-2xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-sm text-slate-50 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                              />
                            </label>
                          </div>
                        </article>
                      ))}
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => persistDraft(pendingDraft.books)}
                          disabled={isPersisting}
                          className="inline-flex items-center justify-center rounded-2xl border border-sky-500/40 bg-sky-500 px-6 py-3 text-sm font-semibold uppercase tracking-[0.3em] text-white disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Persist
                        </button>
                        <button
                          type="button"
                          onClick={() => persistDraft(pendingDraft.originalBooks)}
                          disabled={isPersisting}
                          className="inline-flex items-center justify-center rounded-2xl border border-slate-700 bg-slate-900/70 px-6 py-3 text-sm font-semibold uppercase tracking-[0.3em] text-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Skip review & persist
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
              ) : (
                <section className="rounded-3xl border border-slate-800 bg-slate-900/60 p-6 text-sm text-slate-400">
                  <p>Run a scan to see the review panel here.</p>
                </section>
              )}
            </div>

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
                      <p className="text-lg text-slate-300">
                        {book.author || 'Unknown author'}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </main>
  )
}

export default App
