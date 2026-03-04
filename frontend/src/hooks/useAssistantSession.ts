import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  AssistantMessage,
  AssistantAttachment,
  AssistantResponse,
  AssistantToolLog,
  BookMetadata,
  DetectedBook,
  DraftVerificationResponse,
  PendingDraft,
} from '../types'
import { fetchWithCredentials } from '../api'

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
  isAuthenticated: boolean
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
      notes: typeof book.notes === 'string' ? book.notes : '',
      metadata: {
        reading_status: metadata.reading_status ?? null,
        tags: ensureStringArray(metadata.tags),
        genres: ensureStringArray(metadata.genres),
      },
    }
  })

const normalizeAttachments = (value: unknown): AssistantAttachment[] => {
  if (!Array.isArray(value)) return []
  const normalized: AssistantAttachment[] = []
  value.forEach((attachment) => {
    if (!attachment || typeof attachment !== 'object') return
    const record = attachment as { url?: unknown; filename?: unknown; content_type?: unknown }
    if (typeof record.url !== 'string' || typeof record.filename !== 'string') return
    normalized.push({
      url: record.url,
      filename: record.filename,
      content_type: typeof record.content_type === 'string' ? record.content_type : null,
    })
  })
  return normalized
}

const normalizeMessages = (messages: AssistantMessage[] = []) =>
  // The backend persists tool-call transcripts alongside user/assistant messages.
  // Filter those out here so the chat UI only renders user-visible turns.
  messages
    .filter((message) => message.role === 'user' || message.role === 'assistant')
    .map((message) => ({
      ...message,
      id: message.id ?? createClientId(),
      attachments: normalizeAttachments(message.attachments),
    }))

const shouldRefreshLibrary = (toolLogs: AssistantToolLog[] = []) =>
  // Assistant tool logs are the only signal that a server-side mutation
  // happened outside the library UI. Refresh the library when we see
  // mutating tools so the unified view reflects deletes/updates immediately.
  toolLogs.some(
    (log) => log.tool === 'add_books' || log.tool === 'update_books' || log.tool === 'delete_books',
  )

const buildOptimisticAttachments = (files: File[]): AssistantAttachment[] => {
  // We create temporary object URLs so the optimistic user message can render
  // image previews immediately while the backend processes the scan request.
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return []
  }
  return files
    .map((file) => ({
      url: URL.createObjectURL(file),
      filename: file.name,
      content_type: file.type,
    }))
    .filter((attachment) => attachment.url)
}

let conversationSummariesCache: ConversationSummary[] | null = null
let conversationSummariesPromise: Promise<ConversationSummary[]> | null = null

export const resetConversationSummariesCacheForTests = () => {
  conversationSummariesCache = null
  conversationSummariesPromise = null
}

const PENDING_DRAFT_STORAGE_PREFIX = 'chrollo.pendingDraft'

const storageKeyForConversation = (conversationId: string) =>
  `${PENDING_DRAFT_STORAGE_PREFIX}:${conversationId}`

const readPendingDraftFromStorage = (conversationId: string): PendingDraft | null => {
  if (typeof window === 'undefined') {
    return null
  }

  const raw = window.localStorage.getItem(storageKeyForConversation(conversationId))
  if (!raw) {
    return null
  }

  try {
    return JSON.parse(raw) as PendingDraft
  } catch {
    window.localStorage.removeItem(storageKeyForConversation(conversationId))
    return null
  }
}

const fetchConversationSummaries = async (): Promise<ConversationSummary[]> => {
  if (conversationSummariesCache) {
    return conversationSummariesCache
  }

  if (conversationSummariesPromise) {
    return conversationSummariesPromise
  }

  conversationSummariesPromise = (async () => {
    const response = await fetchWithCredentials('/api/conversations')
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

export default function useAssistantSession({
  reloadBooks,
  isAuthenticated,
}: UseAssistantSessionParams) {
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
  const verificationRef = useRef<string | null>(null)
  // Track object URLs so we can revoke them once the server sends back
  // its canonical message list and we no longer need the temp previews.
  const optimisticPreviewUrlsRef = useRef<string[]>([])
  const lastStoredDraftConversationId = useRef<string | null>(null)

  const appendAssistantMessage = useCallback((content: string) => {
    setAssistantMessages((previous) => [
      ...previous,
      { id: createClientId(), role: 'assistant', content },
    ])
  }, [])

  const loadConversationDetail = useCallback(async (conversationId: string) => {
    const response = await fetchWithCredentials(`/api/conversations/${conversationId}`)
    if (!response.ok) {
      throw new Error('Unable to load conversation.')
    }

    const payload = (await response.json()) as ConversationDetailResponse
    setAssistantMessages(normalizeMessages(payload.messages ?? []))
    setAssistantToolLogs(payload.tool_logs ?? [])
    const storedDraft = readPendingDraftFromStorage(payload.conversation_id)
    setPendingDraft(storedDraft)
    setSelectedConversationId(payload.conversation_id)
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') {
      return
    }

    if (pendingDraft?.conversationId) {
      window.localStorage.setItem(
        storageKeyForConversation(pendingDraft.conversationId),
        JSON.stringify(pendingDraft),
      )
      lastStoredDraftConversationId.current = pendingDraft.conversationId
      return
    }

    if (lastStoredDraftConversationId.current) {
      window.localStorage.removeItem(
        storageKeyForConversation(lastStoredDraftConversationId.current),
      )
      lastStoredDraftConversationId.current = null
    }
  }, [pendingDraft])

  useEffect(() => {
    let isMounted = true

    const loadConversations = async () => {
      if (!isAuthenticated) {
        conversationSummariesCache = null
        conversationSummariesPromise = null
        setConversations([])
        setSelectedConversationId(null)
        setPendingDraft(null)
        return
      }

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
  }, [isAuthenticated])

  const startVerification = useCallback(
    (draftId: string, conversationId: string | null) => {
      if (!conversationId) {
        setScanError('Unable to verify draft.')
        return
      }
      verificationRef.current = draftId
      setScanError(null)
      appendAssistantMessage('Verifying details and fetching ISBNs…')

      const poll = async () => {
        try {
          const startResponse = await fetchWithCredentials(`/api/drafts/${draftId}/verify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ conversation_id: conversationId }),
          })
          if (!startResponse.ok) {
            throw new Error('Unable to start verification.')
          }

          while (verificationRef.current === draftId) {
            const statusResponse = await fetchWithCredentials(`/api/drafts/${draftId}/verify`)
            if (!statusResponse.ok) {
              throw new Error('Unable to read verification status.')
            }

            const payload = (await statusResponse.json()) as DraftVerificationResponse

            if (payload.status === 'complete') {
              const hasIdentification = Array.isArray(payload.books) && payload.books.length > 0
              setPendingDraft((current) => {
                if (!current || current.draftId !== draftId) {
                  return current
                }
                const updatedBooks = hasIdentification
                  ? normalizeBooks(payload.books)
                  : current.books
                return { ...current, books: updatedBooks, isVerified: true }
              })
              // Do not append a "Review or Save?" transcript message after verification.
              // The CTA buttons are the single prompt so the chat history stays clean and
              // we avoid repeating a hardcoded phrase in the conversation transcript.
              verificationRef.current = null
              return
            }

            if (payload.status === 'failed') {
              setScanError(payload.summary ?? 'Verification failed.')
              verificationRef.current = null
              return
            }

            await new Promise((resolve) => setTimeout(resolve, 2000))
          }
        } catch (error) {
          setScanError(error instanceof Error ? error.message : 'Verification failed.')
          if (verificationRef.current === draftId) {
            verificationRef.current = null
          }
        }
      }

      void poll()
    },
    [appendAssistantMessage, setPendingDraft, setScanError],
  )

  const handleScan = useCallback(
    async (userMessage: string, files: File[]) => {
      setIsScanning(true)
      setScanError(null)

      const optimisticAttachments = buildOptimisticAttachments(files)
      const optimisticUserMessage: AssistantMessage = {
        id: createClientId(),
        role: 'user',
        content: userMessage || (files.length > 0 ? `[Uploaded ${files.length} image(s)]` : ''),
        attachments: optimisticAttachments,
      }
      setAssistantMessages((previous) => [...previous, optimisticUserMessage])
      optimisticPreviewUrlsRef.current = optimisticAttachments.map((attachment) => attachment.url)

      try {
        const formData = new FormData()
        formData.append('message', userMessage)
        files.forEach((file) => formData.append('images', file))
        if (selectedConversationId) {
          formData.append('conversation_id', selectedConversationId)
        }

        const response = await fetchWithCredentials('/api/assistant', {
          method: 'POST',
          body: formData,
        })

        if (!response.ok) {
          if (response.status === 410) {
            setSelectedConversationId(null)
            setPendingDraft(null)
            conversationSummariesCache = null
          }
          throw new Error('Unable to start the scan.')
        }

        const payload = (await response.json()) as AssistantResponse
        const books = normalizeBooks(payload.books ?? [])

        const draftId = typeof payload.draft_id === 'string' ? payload.draft_id.trim() : ''
        const hasDraftId = draftId.length > 0

        if (hasDraftId && books.length > 0) {
          // Only set a pending draft when the backend created a real draft id for the scan.
          // List_books or other assistant replies can include books without drafts, and we
          // should not show Review & Save CTAs for those non-draft responses.
          // Normalize the draft id once and reuse it for both draft state and
          // verification polling so whitespace-only ids never trigger draft UI.
          // This keeps the pending draft CTA and the verification poll in sync
          // and avoids polling with an invalid draft id that would never resolve.
          setPendingDraft({
            draftId,
            books,
            originalBooks: books.map((book) => ({ ...book })),
            isVerified: false,
            conversationId: payload.conversation_id,
          })
        } else {
          setPendingDraft(null)
        }

        setAssistantMessages(normalizeMessages(payload.messages ?? []))
        const toolLogs = payload.tool_logs ?? []
        setAssistantToolLogs(toolLogs)

        if (isAuthenticated && shouldRefreshLibrary(toolLogs)) {
          await reloadBooks()
        }

        if (optimisticPreviewUrlsRef.current.length > 0 && typeof URL !== 'undefined') {
          optimisticPreviewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url))
          optimisticPreviewUrlsRef.current = []
        }

        const hasDraftBooks = Array.isArray(payload.books) && payload.books.length > 0
        if (hasDraftId && hasDraftBooks) {
          startVerification(draftId, payload.conversation_id)
        } else if (verificationRef.current) {
          verificationRef.current = null
        }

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
    [isAuthenticated, reloadBooks, selectedConversationId, startVerification],
  )

  const handleSaveDraft = useCallback(
    async (booksToPersist: DetectedBook[]) => {
      if (!pendingDraft) return

      setIsPersisting(true)
      setPersistError(null)

      try {
        const sanitizedBooks = booksToPersist.map(({ title, author, isbn, notes, metadata }) => ({
          title,
          author,
          isbn,
          notes: notes?.trim() || null,
          metadata: {
            reading_status: metadata?.reading_status ?? null,
            tags: metadata?.tags ?? [],
            genres: metadata?.genres ?? [],
          },
        }))
        const response = await fetchWithCredentials(`/api/drafts/${pendingDraft.draftId}/persist`, {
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

  const handleQuickSaveDraft = useCallback(async () => {
    if (!pendingDraft) return
    await handleSaveDraft(pendingDraft.books)
  }, [handleSaveDraft, pendingDraft])

  const onDraftFieldChange = useCallback(
    (index: number, field: 'title' | 'author' | 'notes', value: string) => {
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

  const handleCancelDraft = useCallback(async () => {
    if (!pendingDraft) return
    if (!pendingDraft.draftId) {
      setPendingDraft(null)
      return
    }

    // Stop any in-flight verification polling before clearing the draft state.
    verificationRef.current = null
    setScanError(null)
    setPersistError(null)

    try {
      const response = await fetchWithCredentials(`/api/drafts/${pendingDraft.draftId}`, {
        method: 'DELETE',
      })
      if (!response.ok) {
        throw new Error('Unable to cancel draft.')
      }
      setIsModalOpen(false)
      setPendingDraft(null)
    } catch (cause) {
      setScanError(cause instanceof Error ? cause.message : 'Unable to cancel draft.')
    }
  }, [pendingDraft])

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
    handleQuickSaveDraft,
    handleNewConversation,
    onDraftFieldChange,
    onDraftRemove,
    updateDraftMetadata,
    handleCancelDraft,
  }
}
