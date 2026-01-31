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
