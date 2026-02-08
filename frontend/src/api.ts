export type BookMetadata = {
  reading_status: string | null
  tags: string[]
  genres: string[]
}

export type BookRow = {
  id?: number
  title: string
  author: string
  isbn?: string
  notes?: string
  metadata?: BookMetadata
}

export interface BookFilters {
  status?: string
  tag?: string
}

export type MetadataVocabularyEntry = {
  defaults: string[]
  custom: string[]
}

export type MetadataVocabularyResponse = {
  reading_statuses: MetadataVocabularyEntry
  genres: MetadataVocabularyEntry
}

export const fetchWithCredentials = (input: RequestInfo | URL, init?: RequestInit) =>
  fetch(input, { credentials: 'include', ...(init ?? {}) })

export async function fetchBooks(filters?: BookFilters): Promise<BookRow[]> {
  const params = new URLSearchParams()
  if (filters?.status) {
    params.append('status', filters.status)
  }
  if (filters?.tag) {
    params.append('tag', filters.tag)
  }
  const query = params.toString()
  const response = await fetchWithCredentials(`/api/books${query ? `?${query}` : ''}`)
  if (!response.ok) {
    throw new Error('Failed to load current books')
  }
  return response.json()
}

export async function fetchMetadataVocabulary(): Promise<MetadataVocabularyResponse> {
  const response = await fetchWithCredentials('/api/metadata/vocabulary')
  if (!response.ok) {
    throw new Error('Failed to load metadata vocabulary')
  }
  return response.json()
}
