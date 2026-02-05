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
  isCollapsed: boolean
  onToggle: () => void
}

export default function Sidebar({
  conversations,
  activeId,
  onSelect,
  onNewConversation,
  isCollapsed,
  onToggle,
}: Props) {
  const { toggleTheme } = useTheme()

  return (
    <aside
      onClick={() => isCollapsed && onToggle()}
      className={`sidebar-transition relative flex h-full flex-col border-r border-white/10 backdrop-blur-xl transition-[width] duration-300 ${isCollapsed ? 'w-16 cursor-pointer' : 'w-72'
        }`}
      style={{
        backgroundColor: 'var(--card-background)',
        borderColor: 'var(--border-strong)',
      }}
    >
      <div className="flex h-16 items-center justify-between px-4">
        {!isCollapsed && (
          <span className="text-xs font-bold uppercase tracking-[0.3em] text-slate-500">
            Chrollo
          </span>
        )}
        <button
          onClick={onToggle}
          className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-slate-800"
        >
          {isCollapsed ? '→' : '←'}
        </button>
      </div>

      <div className="mt-4 px-2">
        <button
          onClick={onNewConversation}
          className={`flex w-full items-center gap-3 rounded-xl bg-slate-800 p-3 text-sm font-medium transition hover:bg-slate-700 ${isCollapsed ? 'justify-center' : ''
            }`}
        >
          <span>＋</span>
          {!isCollapsed && <span>New Scan</span>}
        </button>
      </div>

      <nav className="mt-8 flex-1 overflow-y-auto px-2 no-scrollbar">
        {!isCollapsed && <h3 className="mb-4 px-2 text-xs font-semibold text-slate-500">Recent</h3>}
        <div className="space-y-1">
          {conversations.map((conv, index) => (
            <button
              key={conv.id ?? `${conv.lastActive}-${index}`}
              onClick={() => onSelect(conv.id)}
              className={`flex w-full items-center gap-3 rounded-xl p-3 text-left text-sm transition ${activeId === conv.id
                  ? 'bg-sky-500/10 text-sky-400'
                  : 'hover:bg-slate-900 text-slate-300'
                } ${isCollapsed ? 'justify-center' : ''}`}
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

      <div className="mt-4 flex justify-start px-3 pb-4">
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation()
            toggleTheme()
          }}
          className="gear-toggle flex items-center gap-2 px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.3em]"
        >
          <span aria-hidden>⚙️</span>
          {!isCollapsed && <span>Theme</span>}
        </button>
      </div>
    </aside>
  )
}
