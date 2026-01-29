import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { fetchBooks } from './api'
import type { BookRow } from './api'
import AgenticScanForm from './components/AgenticScanForm'
import CurrentBooks from './components/CurrentBooks'
import ReviewDraftPanel from './components/ReviewDraftPanel'
import './App.css'
import type { DetectedBook, LoadStatus, PendingDraft } from './types'

function App() {
  // Local state mirrors all of the core flows: loading the persisted books list,
  // driving the agentic scan form, tracking the pending draft for review, and
  // surfacing errors or spinners for each asynchronous interaction.
  const [books, setBooks] = useState<BookRow[]>([])
  const [status, setStatus] = useState<LoadStatus>('loading')
  const [error, setError] = useState<string>()
  const [message, setMessage] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [pendingDraft, setPendingDraft] = useState<PendingDraft | null>(null)
  const [scanError, setScanError] = useState<string | null>(null)
  const [persistError, setPersistError] = useState<string | null>(null)
  const [isScanning, setIsScanning] = useState(false)
  const [isPersisting, setIsPersisting] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Fetch the latest persisted books from `/api/books` and update the loader state.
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

  // Keep a reference to the selected image so we can send it to the backend or clear the input afterwards.
  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files
    setSelectedFile(fileList?.[0] ?? null)
  }

  // Submit the message + image to `/api/chat` and stash the returned draft/books for review.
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

  // Update a single book field inside the pending draft while preserving immutability.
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

  // Send the reviewed book list to `/api/drafts/:id/persist`, refresh the bookshelf, and clear the draft.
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
              <AgenticScanForm
                message={message}
                onMessageChange={setMessage}
                onFileChange={handleFileChange}
                onScan={handleScan}
                selectedFileName={selectedFile?.name ?? null}
                isScanning={isScanning}
                scanError={scanError}
                canScan={Boolean(selectedFile)}
                fileInputRef={fileInputRef}
              />

              {pendingDraft ? (
                <ReviewDraftPanel
                  pendingDraft={pendingDraft}
                  isPersisting={isPersisting}
                  persistError={persistError}
                  onFieldChange={updateDraftBookField}
                  onPersist={persistDraft}
                  onSkip={() => persistDraft(pendingDraft.originalBooks)}
                />
              ) : (
                <section className="rounded-3xl border border-slate-800 bg-slate-900/60 p-6 text-sm text-slate-400">
                  <p>Run a scan to see the review panel here.</p>
                </section>
              )}
            </div>

            <CurrentBooks books={books} status={status} error={error} />
          </div>
        </div>
      </div>
    </main>
  )
}

export default App
