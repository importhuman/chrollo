import { useState } from 'react'
import Sidebar from './components/Sidebar'
import UnifiedChat from './components/UnifiedChat'
import LibraryList from './components/LibraryList'
import EditDraftModal from './components/EditDraftModal'
import EditorialPanel from './components/EditorialPanel'
import ThemePanel from './components/ThemePanel'
import { Agentation } from 'agentation'
import './App.css'
import type {
  AssistantMessage,
  AssistantResponse,
  AssistantToolLog,
  DetectedBook,
  PendingDraft,
} from './types'
import useBooks from './hooks/useBooks'

type ConversationSummary = {
  id: string
  lastActive: string
}

function App() {
  const { books, status, error, reload } = useBooks()
  const [pendingDraft, setPendingDraft] = useState<PendingDraft | null>(null)
  const [scanError, setScanError] = useState<string | null>(null)
  const [persistError, setPersistError] = useState<string | null>(null)
  const [isScanning, setIsScanning] = useState(false)
  const [isPersisting, setIsPersisting] = useState(false)
  const [assistantMessages, setAssistantMessages] = useState<AssistantMessage[]>([])
  const [, setAssistantToolLogs] = useState<AssistantToolLog[]>([])
  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(true)
  const [isModalOpen, setIsModalOpen] = useState(false)

  const handleScan = async (userMessage: string, files: File[]) => {
    setIsScanning(true)
    setScanError(null)

    // Optimistic update: Add user message to the thread immediately
    const optimisticUserMessage: AssistantMessage = {
      role: 'user',
      content: userMessage || (files.length > 0 ? `[Uploaded ${files.length} image(s)]` : ''),
    }
    setAssistantMessages((prev) => [...prev, optimisticUserMessage])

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
      const normalizedBooks = (payload.books ?? []).map((book) => ({ ...book }))

      if (normalizedBooks.length > 0) {
        setPendingDraft({
          draftId: payload.draft_id,
          books: normalizedBooks,
          originalBooks: normalizedBooks.map((book) => ({ ...book })),
        })
      } else {
        setPendingDraft(null)
      }

      // Update with the full history from backend (which includes the assistant's reply)
      setAssistantMessages(payload.messages ?? [])
      setAssistantToolLogs(payload.tool_logs ?? [])

      const timestamp = new Date().toISOString()
      setConversations((current) => {
        const updated = current.filter((c) => c.id !== payload.conversation_id)
        return [{ id: payload.conversation_id, lastActive: timestamp }, ...updated]
      })
      setSelectedConversationId(payload.conversation_id)
    } catch (cause) {
      setScanError(cause instanceof Error ? cause.message : 'Scan failed')
    } finally {
      setIsScanning(false)
    }
  }

  const handleSaveDraft = async (booksToPersist: DetectedBook[]) => {
    if (!pendingDraft) return

    setIsPersisting(true)
    setPersistError(null)

    try {
      const response = await fetch(`/api/drafts/${pendingDraft.draftId}/persist`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ books: booksToPersist }),
      })

      if (!response.ok) throw new Error('Unable to save to library.')

      await reload()
      setIsModalOpen(false)
      setPendingDraft(null)
    } catch (cause) {
      setPersistError(cause instanceof Error ? cause.message : 'Unable to save.')
    } finally {
      setIsPersisting(false)
    }
  }

  const handleNewConversation = () => {
    setSelectedConversationId(null)
    setAssistantMessages([])
    setAssistantToolLogs([])
    setPendingDraft(null)
  }

  return (
    <div className="flex h-screen min-h-screen w-full overflow-hidden font-sans">
      <aside className="hidden lg:flex w-[30%] flex-col border-r border-white/10 bg-[color:var(--card-background)]">
        <EditorialPanel pendingDraft={pendingDraft} onNewConversation={handleNewConversation} />
      </aside>

      <main className="flex flex-1 flex-col overflow-hidden">
        <div className="flex flex-1 min-h-0 overflow-hidden border-b border-white/10">
          <Sidebar
            conversations={conversations}
            activeId={selectedConversationId}
            onSelect={setSelectedConversationId}
            onNewConversation={handleNewConversation}
            isCollapsed={isSidebarCollapsed}
            onToggle={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          />

          <div className="flex-1 min-w-0">
            <UnifiedChat
              messages={assistantMessages}
              onScan={handleScan}
              isScanning={isScanning}
              scanError={scanError}
              pendingDraft={pendingDraft}
              onOpenEdits={() => setIsModalOpen(true)}
            />
          </div>
        </div>

        <div className="border-t border-white/10 bg-[color:var(--card-background)] p-6">
          <ThemePanel />
        </div>
      </main>

      <aside className="hidden lg:flex w-[34%] flex-col border-l border-white/10 bg-[color:var(--card-background)]">
        <LibraryList books={books} status={status} error={error ?? null} />
      </aside>

      <EditDraftModal
        isOpen={isModalOpen}
        pendingDraft={pendingDraft}
        isPersisting={isPersisting}
        persistError={persistError}
        onFieldChange={(index, field, value) => {
          setPendingDraft((current) => {
            if (!current) return null
            const updated = [...current.books]
            updated[index] = { ...updated[index], [field]: value }
            return { ...current, books: updated }
          })
        }}
        onRemove={(index) => {
          setPendingDraft((current) => {
            if (!current) return null
            const updated = current.books.filter((_, i) => i !== index)
            return { ...current, books: updated }
          })
        }}
        onSave={handleSaveDraft}
        onClose={() => setIsModalOpen(false)}
      />
      {import.meta.env.DEV && <Agentation />}
    </div>
  )
}

export default App
