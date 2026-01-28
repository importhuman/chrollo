import { useEffect, useState } from 'react'
import { fetchBooks, BookRow } from './api'
import './App.css'

type LoadStatus = 'loading' | 'loaded' | 'error'

function App() {
  const [books, setBooks] = useState<BookRow[]>([])
  const [status, setStatus] = useState<LoadStatus>('loading')
  const [error, setError] = useState<string>()

  useEffect(() => {
    let active = true
    setStatus('loading')

    fetchBooks()
      .then((payload) => {
        if (!active) {
          return
        }
        setBooks(payload)
        setStatus('loaded')
      })
      .catch((cause) => {
        if (!active) {
          return
        }
        setError(cause instanceof Error ? cause.message : 'Unable to load books')
        setStatus('error')
      })

    return () => {
      active = false
    }
  }, [])

  return (
    <main className="min-h-screen bg-slate-950 text-slate-50">
      <div className="relative isolate overflow-hidden px-4 py-12 sm:py-16">
        <div className="mx-auto flex max-w-5xl flex-col gap-10">
          <header className="space-y-3">
            <p className="text-xs uppercase tracking-[0.4em] text-slate-400">
              chrollo • library guard
            </p>
            <h1 className="text-4xl font-semibold text-slate-100 sm:text-5xl">
              Current Bookshelf
            </h1>
            <p className="max-w-2xl text-lg text-slate-300">
              This view surfaces every persisted detection stored in SQLite. The list updates after
              every publish but still stays lightweight for quick reviews.
            </p>
          </header>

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
                No books have been persisted yet. Upload an image and publish a draft to see the
                first entry.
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
    </main>
  )
}

export default App
