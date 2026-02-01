import { useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import AgenticScanForm from './components/AgenticScanForm'
import AssistantChat from './components/AssistantChat'
import ConversationSidebar from './components/ConversationSidebar'
import CurrentBooks from './components/CurrentBooks'
import EditsDrawer from './components/EditsDrawer'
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
  const [message, setMessage] = useState('')
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])
  const [pendingDraft, setPendingDraft] = useState<PendingDraft | null>(null)
  const [scanError, setScanError] = useState<string | null>(null)
  const [persistError, setPersistError] = useState<string | null>(null)
  const [isScanning, setIsScanning] = useState(false)
  const [isPersisting, setIsPersisting] = useState(false)
  const [assistantMessages, setAssistantMessages] = useState<AssistantMessage[]>([])
  const [assistantBooks, setAssistantBooks] = useState<DetectedBook[]>([])
  const [assistantToolLogs, setAssistantToolLogs] = useState<AssistantToolLog[]>([])
  const [assistantConversationId, setAssistantConversationId] = useState<string | null>(null)
  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [isEditsOpen, setIsEditsOpen] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files
    setSelectedFiles(fileList ? Array.from(fileList) : [])
  }

  const handleScan = async () => {
    if (!selectedFiles.length) {
      setScanError('Attach an image before scanning.')
      return
    }

    setIsScanning(true)
    setScanError(null)

    try {
      const formData = new FormData()
      formData.append('message', message)
      selectedFiles.forEach((file) => formData.append('images', file))

      const response = await fetch('/api/assistant', {
        method: 'POST',
        body: formData,
      })

      if (!response.ok) {
        throw new Error('Unable to start the scan.')
      }

      const payload = (await response.json()) as AssistantResponse
      const normalizedBooks = (payload.books ?? []).map((book) => ({ ...book }))

      setPendingDraft({
        draftId: payload.draft_id,
        books: normalizedBooks,
        originalBooks: normalizedBooks.map((book) => ({ ...book })),
      })
      setAssistantMessages(payload.messages ?? [])
      setAssistantBooks(payload.books ?? [])
      setAssistantToolLogs(payload.tool_logs ?? [])
      setAssistantConversationId(payload.conversation_id)
      setIsEditsOpen(true)
      setSelectedFiles([])
      setMessage('')
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }

      const timestamp = new Date().toISOString()
      setConversations((current) => {
        const updated = current.filter((conversation) => conversation.id !== payload.conversation_id)
        return [{ id: payload.conversation_id, lastActive: timestamp }, ...updated]
      })
      setSelectedConversationId(payload.conversation_id)
    } catch (cause) {
      setScanError(cause instanceof Error ? cause.message : 'Scan failed')
    } finally {
      setIsScanning(false)
    }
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
      await reload()
      setIsEditsOpen(false)
      setAssistantBooks([])
      setAssistantToolLogs([])
      setPendingDraft(null)
    } catch (cause) {
      setPersistError(cause instanceof Error ? cause.message : 'Unable to persist the draft.')
    } finally {
      setIsPersisting(false)
    }
  }

  const handleSkip = async () => {
    if (!pendingDraft) {
      return
    }
    await persistDraft(pendingDraft.originalBooks)
  }

  const handleOpenEdits = () => {
    if (pendingDraft && pendingDraft.books.length > 0) {
      setIsEditsOpen(true)
    }
  }

  const handleSidebarSelect = (conversationId: string) => {
    setSelectedConversationId(conversationId)
  }

  const handleToggleSidebar = () => {
    setIsSidebarCollapsed((current) => !current)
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
              Upload shelves or attach images, ask the assistant to inspect them, and review drafts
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
                selectedFiles={selectedFiles}
                isScanning={isScanning}
                scanError={scanError}
                canScan={selectedFiles.length > 0}
                fileInputRef={fileInputRef}
              />

              <div className="grid gap-6 lg:grid-cols-[auto_1fr]">
                <ConversationSidebar
                  conversations={conversations}
                  activeId={selectedConversationId}
                  isCollapsed={isSidebarCollapsed}
                  onSelect={handleSidebarSelect}
                  onToggle={handleToggleSidebar}
                />
                <AssistantChat
                  messages={assistantMessages}
                  books={assistantBooks}
                  toolLogs={assistantToolLogs}
                  pendingDraftId={pendingDraft?.draftId ?? null}
                  onOpenEdits={handleOpenEdits}
                />
              </div>
            </div>

            <CurrentBooks books={books} status={status} error={error} />
          </div>
        </div>
      </div>

      <EditsDrawer
        isOpen={isEditsOpen}
        pendingDraft={pendingDraft}
        isPersisting={isPersisting}
        persistError={persistError}
        onFieldChange={(index, field, value) =>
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
        onPersist={persistDraft}
        onSkip={handleSkip}
        onClose={() => setIsEditsOpen(false)}
      />
    </main>
  )
}

export default App
