import { useEffect, useState } from 'react'
import type { MetadataVocabularyResponse } from '../api'
import { fetchMetadataVocabulary } from '../api'

export default function useMetadataVocabulary(isAuthenticated: boolean) {
  const [vocabulary, setVocabulary] = useState<MetadataVocabularyResponse | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let isCurrent = true
    const handleTimeout = window.setTimeout(() => {
      if (!isAuthenticated) {
        setVocabulary(null)
        setError(null)
        setIsLoading(false)
        return
      }

      setIsLoading(true)
      void fetchMetadataVocabulary()
        .then((data) => {
          if (isCurrent) {
            setVocabulary(data)
            setError(null)
          }
        })
        .catch((err) => {
          if (isCurrent) {
            setError(err?.message ?? 'Unable to load metadata vocabulary')
          }
        })
        .finally(() => {
          if (isCurrent) {
            setIsLoading(false)
          }
        })
    }, 0)

    return () => {
      isCurrent = false
      window.clearTimeout(handleTimeout)
    }
  }, [isAuthenticated])

  return { vocabulary, isLoading, error }
}
