export type DetectedBook = {
  title?: string
  author?: string
}

export type PendingDraft = {
  draftId: string
  books: DetectedBook[]
  originalBooks: DetectedBook[]
}

export type LoadStatus = 'loading' | 'loaded' | 'error'

export type AssistantMessage = {
  role: 'user' | 'assistant'
  content: string
}

export type AssistantToolLog = {
  tool: string
  image: string | null
  books: DetectedBook[]
  raw_response: string
}

export type AssistantResponse = {
  conversation_id: string
  draft_id: string
  expires_at: string
  messages: AssistantMessage[]
  books: DetectedBook[]
  tool_logs: AssistantToolLog[]
}
