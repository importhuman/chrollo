import { useState } from 'react'
import Sidebar from './components/Sidebar'
import UnifiedChat from './components/UnifiedChat'
import LibraryList from './components/LibraryList'
import EditDraftModal from './components/EditDraftModal'
import { Agentation } from 'agentation'
import './App.css'
import useBooks from './hooks/useBooks'
import useAssistantSession from './hooks/useAssistantSession'

function App() {
  const { books, status, error, reload } = useBooks()
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(true)
  const {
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
    setSelectedConversationId,
    handleScan,
    handleSaveDraft,
    handleNewConversation,
    onDraftFieldChange,
    onDraftRemove,
  } = useAssistantSession({ reloadBooks: reload })

  return (
    <div className="flex h-screen min-h-screen w-full overflow-hidden font-sans">
      <Sidebar
        conversations={conversations}
        activeId={selectedConversationId}
        onSelect={setSelectedConversationId}
        onNewConversation={handleNewConversation}
        isCollapsed={isSidebarCollapsed}
        onToggle={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
      />

      <div className="flex flex-1 min-h-0" style={{ backgroundColor: 'var(--chat-background)' }}>
        <UnifiedChat
          messages={assistantMessages}
          onScan={handleScan}
          isScanning={isScanning}
          scanError={scanError}
          pendingDraft={pendingDraft}
          onOpenEdits={() => setIsModalOpen(true)}
        />
      </div>

      <aside
        className="hidden lg:flex w-[34%] flex-col border-l"
        style={{
          borderColor: 'var(--border-strong)',
          backgroundColor: 'var(--card-background)',
        }}
      >
        <LibraryList books={books} status={status} error={error ?? null} />
      </aside>

      <EditDraftModal
        isOpen={isModalOpen}
        pendingDraft={pendingDraft}
        isPersisting={isPersisting}
        persistError={persistError}
        onFieldChange={onDraftFieldChange}
        onRemove={onDraftRemove}
        onSave={handleSaveDraft}
        onClose={() => setIsModalOpen(false)}
      />
      {import.meta.env.DEV && <Agentation />}
    </div>
  )
}

export default App
