import { useCallback, useEffect, useState } from 'react'
import type {
  AssistantMessage,
  AssistantResponse,
  AssistantToolLog,
  BookMetadata,
  DetectedBook,
  PendingDraft,
} from '../types'

export type ConversationSummary = {
  id: string
  lastActive: string
}

type ConversationDetailResponse = {
  conversation_id: string
  messages: AssistantMessage[]
  tool_logs: AssistantToolLog[]
}

type UseAssistantSessionParams = {
  reloadBooks: () => Promise<void>
}

const createClientId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

const ensureStringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []

const normalizeBooks = (books: DetectedBook[] = []) =>
  books.map((book) => {
    const metadata = book.metadata ?? { reading_status: null, tags: [], genres: [] }
    return {
      ...book,
      id: book.id ?? createClientId(),
      metadata: {
        reading_status: metadata.reading_status ?? null,
        tags: ensureStringArray(metadata.tags),
        genres: ensureStringArray(metadata.genres),
      },
    }
  })

const normalizeMessages = (messages: AssistantMessage[] = []) =>
  messages.map((message) => ({ ...message, id: message.id ?? createClientId() }))

let conversationSummariesCache: ConversationSummary[] | null = null
let conversationSummariesPromise: Promise<ConversationSummary[]> | null = null

export const resetConversationSummariesCacheForTests = () => {
  conversationSummariesCache = null
  conversationSummariesPromise = null
}

const fetchConversationSummaries = async (): Promise<ConversationSummary[]> => {
  if (conversationSummariesCache) {
    return conversationSummariesCache
  }

  if (conversationSummariesPromise) {
    return conversationSummariesPromise
  }

  conversationSummariesPromise = (async () => {
    const response = await fetch('/api/conversations')
    if (!response.ok) {
      return []
    }

    const payload = (await response.json()) as Array<{ id: string; last_active: string }>
    const summaries = payload.map((item) => ({
      id: item.id,
      lastActive: item.last_active,
    }))
    conversationSummariesCache = summaries
    return summaries
  })()

  try {
    return await conversationSummariesPromise
  } finally {
    conversationSummariesPromise = null
  }
}

export default function useAssistantSession({ reloadBooks }: UseAssistantSessionParams) {
  const [pendingDraft, setPendingDraft] = useState<PendingDraft | null>(null)
  const [scanError, setScanError] = useState<string | null>(null)
  const [persistError, setPersistError] = useState<string | null>(null)
  const [isScanning, setIsScanning] = useState(false)
  const [isPersisting, setIsPersisting] = useState(false)
  const [assistantMessages, setAssistantMessages] = useState<AssistantMessage[]>([])
  const [, setAssistantToolLogs] = useState<AssistantToolLog[]>([])
  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null)
  const [isModalOpen, setIsModalOpen] = useState(false)

  const loadConversationDetail = useCallback(async (conversationId: string) => {
    const response = await fetch(`/api/conversations/${conversationId}`)
    if (!response.ok) {
      throw new Error('Unable to load conversation.')
    }

    const payload = (await response.json()) as ConversationDetailResponse
    setAssistantMessages(normalizeMessages(payload.messages ?? []))
    setAssistantToolLogs(payload.tool_logs ?? [])
    setSelectedConversationId(payload.conversation_id)
  }, [])

  useEffect(() => {
    let isMounted = true

    const loadConversations = async () => {
      try {
        const summaries = await fetchConversationSummaries()
        if (!isMounted) return
        setConversations(summaries)
      } catch {
        // Keep existing in-memory behavior if conversation hydration fails.
      }
    }

    void loadConversations()
    return () => {
      isMounted = false
    }
  }, [])

  const handleScan = useCallback(
    async (userMessage: string, files: File[]) => {
      setIsScanning(true)
      setScanError(null)

      const optimisticUserMessage: AssistantMessage = {
        id: createClientId(),
        role: 'user',
        content: userMessage || (files.length > 0 ? `[Uploaded ${files.length} image(s)]` : ''),
      }
      setAssistantMessages((previous) => [...previous, optimisticUserMessage])

      try {
        const formData = new FormData()
        formData.append('message', userMessage)
        files.forEach((file) => formData.append('images', file))
        if (selectedConversationId) {
          formData.append('conversation_id', selectedConversationId)
        }

        const response = await fetch('/api/assistant', {
          method: 'POST',
          body: formData,
        })

        if (!response.ok) {
          throw new Error('Unable to start the scan.')
        }

        const payload = (await response.json()) as AssistantResponse
        const books = normalizeBooks(payload.books ?? [])

        if (books.length > 0) {
          setPendingDraft({
            draftId: payload.draft_id,
            books,
            originalBooks: books.map((book) => ({ ...book })),
          })
        } else {
          setPendingDraft(null)
        }

        setAssistantMessages(normalizeMessages(payload.messages ?? []))
        setAssistantToolLogs(payload.tool_logs ?? [])

        const timestamp = new Date().toISOString()
        setConversations((current) => {
          const updated = current.filter(
            (conversation) => conversation.id !== payload.conversation_id,
          )
          const next = [{ id: payload.conversation_id, lastActive: timestamp }, ...updated]
          conversationSummariesCache = next
          return next
        })
        setSelectedConversationId(payload.conversation_id)
      } catch (cause) {
        setScanError(cause instanceof Error ? cause.message : 'Scan failed')
      } finally {
        setIsScanning(false)
      }
    },
    [selectedConversationId],
  )

  const handleSaveDraft = useCallback(
    async (booksToPersist: DetectedBook[]) => {
      if (!pendingDraft) return

      setIsPersisting(true)
      setPersistError(null)

      try {
        const sanitizedBooks = booksToPersist.map(({ title, author, metadata }) => ({
          title,
          author,
          metadata: {
            reading_status: metadata?.reading_status ?? null,
            tags: metadata?.tags ?? [],
            genres: metadata?.genres ?? [],
          },
        }))
        const response = await fetch(`/api/drafts/${pendingDraft.draftId}/persist`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ books: sanitizedBooks }),
        })

        if (!response.ok) throw new Error('Unable to save to library.')

        await reloadBooks()
        setIsModalOpen(false)
        setPendingDraft(null)
      } catch (cause) {
        setPersistError(cause instanceof Error ? cause.message : 'Unable to save.')
      } finally {
        setIsPersisting(false)
      }
    },
    [pendingDraft, reloadBooks],
  )

  const onDraftFieldChange = useCallback(
    (index: number, field: 'title' | 'author', value: string) => {
      setPendingDraft((current) => {
        if (!current) return null
        const updatedBooks = [...current.books]
        updatedBooks[index] = { ...updatedBooks[index], [field]: value }
        return { ...current, books: updatedBooks }
      })
    },
    [],
  )

  const onDraftRemove = useCallback((index: number) => {
    setPendingDraft((current) => {
      if (!current) return null
      const updatedBooks = current.books.filter((_, listIndex) => listIndex !== index)
      return { ...current, books: updatedBooks }
    })
  }, [])

  const updateDraftMetadata = useCallback((index: number, updates: Partial<BookMetadata>) => {
    setPendingDraft((current) => {
      if (!current) return null
      const updatedBooks = [...current.books]
      const book = updatedBooks[index]
      if (!book) return current
      const metadata: BookMetadata = {
        reading_status: book.metadata?.reading_status ?? null,
        tags: book.metadata?.tags ?? [],
        genres: book.metadata?.genres ?? [],
        ...updates,
      }
      updatedBooks[index] = { ...book, metadata }
      return { ...current, books: updatedBooks }
    })
  }, [])

  const handleNewConversation = useCallback(() => {
    setSelectedConversationId(null)
    setAssistantMessages([])
    setAssistantToolLogs([])
    setPendingDraft(null)
  }, [])

  const handleSelectConversation = useCallback(
    async (conversationId: string) => {
      try {
        await loadConversationDetail(conversationId)
      } catch {
        setScanError('Unable to load conversation.')
      }
    },
    [loadConversationDetail],
  )

  return {
    pendingDraft,
    scanError,
    persistError,
    isScanning,
    isPersisting,
    assistantMessages,
    conversations,
    selectedConversationId,
    isModalOpen,
    setIsModalOpen,
    setSelectedConversationId: handleSelectConversation,
    handleScan,
    handleSaveDraft,
    handleNewConversation,
    onDraftFieldChange,
    onDraftRemove,
    updateDraftMetadata,
  }
}
