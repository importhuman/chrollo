export interface BookRow {
  id?: number
  title: string
  author: string
  isbn?: string
  status?: string
  notes?: string
  tags?: string[]
}

export interface BookFilters {
  status?: string
  tag?: string
}

export async function fetchBooks(filters?: BookFilters): Promise<BookRow[]> {
  const params = new URLSearchParams()
  if (filters?.status) {
    params.append('status', filters.status)
  }
  if (filters?.tag) {
    params.append('tag', filters.tag)
  }
  const query = params.toString()
  const response = await fetch(`/api/books${query ? `?${query}` : ''}`)
  if (!response.ok) {
    throw new Error('Failed to load current books')
  }
  return response.json()
}
