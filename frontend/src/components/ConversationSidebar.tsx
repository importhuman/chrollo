type ConversationSummary = {
  id: string
  lastActive: string
}

type Props = {
  conversations: ConversationSummary[]
  activeId: string | null
  isCollapsed: boolean
  onSelect: (id: string) => void
  onToggle: () => void
}

export default function ConversationSidebar({
  conversations,
  activeId,
  isCollapsed,
  onSelect,
  onToggle,
}: Props) {
  return (
    <aside
      className={`rounded-3xl border border-slate-800 bg-slate-900/60 p-4 text-sm text-slate-300 transition-all ${
        isCollapsed ? 'w-12 overflow-hidden' : 'w-64'
      }`}
    >
      <div className="flex items-center justify-between">
        <p className="text-xs uppercase tracking-[0.3em] text-slate-500">Conversations</p>
        <button
          type="button"
          onClick={onToggle}
          className="text-xs text-slate-400 underline-offset-2 hover:text-slate-100"
        >
          {isCollapsed ? 'Expand' : 'Collapse'}
        </button>
      </div>
      {!isCollapsed && (
        <ul className="mt-3 space-y-2">
          {conversations.length === 0 && <li className="text-slate-500">No conversations yet.</li>}
          {conversations.map((conversation) => (
            <li key={conversation.id}>
              <button
                type="button"
                onClick={() => onSelect(conversation.id)}
                className={`flex w-full flex-col justify-between rounded-2xl border px-3 py-2 text-left text-xs transition hover:border-slate-600 ${
                  activeId === conversation.id
                    ? 'border-sky-500 text-slate-100'
                    : 'border-slate-800 text-slate-300'
                }`}
              >
                <span className="font-semibold">{conversation.id}</span>
                <span className="text-slate-500">
                  {new Date(conversation.lastActive).toLocaleTimeString()}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  )
}
