type ConversationSummary = {
  id: string
  lastActive: string
}

import { useTheme } from '../theme'

type Props = {
  conversations: ConversationSummary[]
  activeId: string | null
  onSelect: (id: string) => void
  onNewConversation: () => void
  viewMode: ViewMode
  onViewChange: (viewMode: ViewMode) => void
  isCollapsed: boolean
  onToggle: () => void
  disableUnified?: boolean
}

type ViewMode = 'unified' | 'assistant' | 'library'

export default function Sidebar({
  conversations,
  activeId,
  onSelect,
  onNewConversation,
  viewMode,
  onViewChange,
  isCollapsed,
  onToggle,
  disableUnified = false,
}: Props) {
  const { toggleTheme } = useTheme()
  const viewOptions: Array<{ id: ViewMode; label: string; icon: string }> = [
    { id: 'unified', label: 'Unified', icon: '▣' },
    { id: 'assistant', label: 'Assistant', icon: '✨' },
    { id: 'library', label: 'Library', icon: '📚' },
  ]

  return (
    <aside
      className={`sidebar-transition relative flex h-full flex-col border-r backdrop-blur-xl transition-[width] duration-300 ${
        isCollapsed ? 'w-16' : 'w-72'
      }`}
      style={{
        backgroundColor: 'var(--card-background)',
        borderColor: 'var(--border-strong)',
      }}
    >
      <div className="flex h-16 items-center justify-between px-4">
        {!isCollapsed && (
          <span
            className="text-xs font-bold uppercase tracking-[0.3em]"
            style={{ color: 'var(--text-muted)' }}
          >
            Chrollo
          </span>
        )}
        <button
          type="button"
          onClick={onToggle}
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="flex h-8 w-8 items-center justify-center rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
          style={{ color: 'var(--text-primary)' }}
        >
          {isCollapsed ? '→' : '←'}
        </button>
      </div>

      <div className="mt-4 px-2">
        <button
          type="button"
          onClick={onNewConversation}
          aria-label="Start new conversation"
          className={`flex w-full items-center gap-3 rounded-xl p-3 text-sm font-medium transition ${
            isCollapsed ? 'justify-center' : ''
          } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2`}
          style={{
            backgroundColor: 'var(--message-background)',
            color: 'var(--text-primary)',
          }}
        >
          <span>＋</span>
          {!isCollapsed && <span>New Scan</span>}
        </button>
      </div>

      {/*
        View selector lets users focus on chat, library, or the combined layout.
        Buttons keep aria-labels even when collapsed to stay accessible.
      */}
      <div className="mt-6 px-2">
        {!isCollapsed && (
          <h3 className="mb-3 px-2 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Views
          </h3>
        )}
        <div className="space-y-1">
          {viewOptions.map((option) => {
            const isActive = viewMode === option.id
            const isDisabled = option.id === 'unified' && disableUnified

            return (
              <button
                type="button"
                key={option.id}
                onClick={() => !isDisabled && onViewChange(option.id)}
                aria-label={`${option.label} view`}
                aria-pressed={isActive}
                aria-disabled={isDisabled}
                className={`flex w-full items-center gap-3 rounded-xl p-3 text-left text-sm font-medium transition ${
                  isCollapsed ? 'justify-center' : ''
                } ${isDisabled ? 'opacity-50 cursor-not-allowed' : ''} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2`}
                style={{
                  backgroundColor: isActive ? 'var(--user-message-background)' : 'transparent',
                  color: isActive ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                <span aria-hidden>{option.icon}</span>
                {!isCollapsed && <span>{option.label}</span>}
              </button>
            )
          })}
        </div>
      </div>

      <nav className="mt-8 flex-1 overflow-y-auto px-2 no-scrollbar">
        {!isCollapsed && (
          <h3 className="mb-4 px-2 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Recent
          </h3>
        )}
        <div className="space-y-1">
          {conversations.map((conv, index) => (
            <button
              type="button"
              key={conv.id ?? `${conv.lastActive}-${index}`}
              onClick={() => onSelect(conv.id)}
              aria-label={`Open conversation ${conv.id}`}
              className={`flex w-full items-center gap-3 rounded-xl p-3 text-left text-sm transition ${
                isCollapsed ? 'justify-center' : ''
              } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2`}
              style={{
                backgroundColor:
                  activeId === conv.id ? 'var(--user-message-background)' : 'transparent',
                color: activeId === conv.id ? 'var(--accent)' : 'var(--text-muted)',
              }}
            >
              <span>💬</span>
              {!isCollapsed && (
                <span className="block truncate">
                  {new Date(conv.lastActive).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              )}
            </button>
          ))}
        </div>
      </nav>

      <div className="mt-4 flex justify-center px-3 pb-4">
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation()
            toggleTheme()
          }}
          aria-label="Toggle theme"
          className="gear-toggle flex items-center gap-2 px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.3em] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
        >
          <span aria-hidden>⚙️</span>
          {!isCollapsed && <span>Theme</span>}
        </button>
      </div>
    </aside>
  )
}
