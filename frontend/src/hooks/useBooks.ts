import { useCallback, useEffect, useState } from 'react'
import { fetchBooks } from '../api'
import type { BookRow } from '../api'
import type { LoadStatus } from '../types'

export default function useBooks({ enabled = true }: { enabled?: boolean } = {}) {
  const [books, setBooks] = useState<BookRow[]>([])
  const [status, setStatus] = useState<LoadStatus>(enabled ? 'loading' : 'loaded')
  const [error, setError] = useState<string>()

  const reload = useCallback(async () => {
    if (!enabled) return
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
  }, [enabled])

  useEffect(() => {
    if (!enabled) return
    const handle = setTimeout(() => {
      void reload()
    }, 0)

    return () => {
      clearTimeout(handle)
    }
  }, [reload, enabled])

  return { books, status, error, reload }
}
