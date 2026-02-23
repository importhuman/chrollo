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

export type BulkMetadataOperations = {
  add_tags?: string[]
  remove_tags?: string[]
  add_genres?: string[]
  remove_genres?: string[]
  set_status?: string
}

export async function updateBook(bookId: number, updates: BookRow): Promise<BookRow> {
  const response = await fetchWithCredentials(`/api/books/${bookId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: updates.title,
      author: updates.author || null,
      isbn: updates.isbn || null,
      notes: updates.notes || null,
      reading_status: updates.metadata?.reading_status || null,
      tags: updates.metadata?.tags || [],
      genres: updates.metadata?.genres || [],
    }),
  })
  if (!response.ok) {
    throw new Error('Failed to update book')
  }
  return response.json()
}

export async function deleteBook(bookId: number): Promise<void> {
  const response = await fetchWithCredentials(`/api/books/${bookId}`, {
    method: 'DELETE',
  })
  if (!response.ok) {
    throw new Error('Failed to delete book')
  }
}

export async function deleteBooks(bookIds: number[]): Promise<number> {
  const response = await fetchWithCredentials('/api/books', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids: bookIds }),
  })
  if (!response.ok) {
    throw new Error('Failed to delete books')
  }
  if (response.status === 204) {
    // Bulk delete returns no body on success.
    return bookIds.length
  }
  const payload = (await response.json()) as { deleted?: number }
  return payload.deleted ?? bookIds.length
}

export async function updateBooksMetadata(
  bookIds: number[],
  operations: BulkMetadataOperations,
): Promise<BookRow[]> {
  const response = await fetchWithCredentials('/api/books/bulk-metadata', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      book_ids: bookIds,
      add_tags: operations.add_tags || [],
      remove_tags: operations.remove_tags || [],
      add_genres: operations.add_genres || [],
      remove_genres: operations.remove_genres || [],
      set_status: operations.set_status || null,
    }),
  })
  if (!response.ok) {
    throw new Error('Failed to update books metadata')
  }
  return response.json()
}

export async function createBook(book: BookRow): Promise<BookRow> {
  const response = await fetchWithCredentials('/api/books', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: book.title,
      author: book.author || null,
      isbn: book.isbn || null,
      notes: book.notes || null,
      reading_status: book.metadata?.reading_status || null,
      tags: book.metadata?.tags || [],
      genres: book.metadata?.genres || [],
    }),
  })
  if (!response.ok) {
    throw new Error('Failed to create book')
  }
  return response.json()
}
