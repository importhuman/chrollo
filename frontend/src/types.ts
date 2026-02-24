export type BookMetadata = {
  reading_status: string | null
  tags: string[]
  genres: string[]
}

export type DetectedBook = {
  id?: string
  title?: string
  author?: string
  isbn?: string
  notes?: string
  metadata?: BookMetadata
}

export type PendingDraft = {
  draftId: string
  books: DetectedBook[]
  originalBooks: DetectedBook[]
  isVerified: boolean
  conversationId?: string
}

export type LoadStatus = 'loading' | 'loaded' | 'error'

export type AssistantMessage = {
  id?: string
  role: 'user' | 'assistant'
  content: string
  attachments?: AssistantAttachment[]
}

export type AssistantAttachment = {
  url: string
  filename: string
  content_type?: string | null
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

export type DraftVerificationResponse = {
  status: 'pending' | 'complete' | 'failed'
  summary: string | null
  books: DetectedBook[]
}
