export interface BookRow {
  id: number
  detection_id: number
  title: string
  author: string
}

export async function fetchBooks(): Promise<BookRow[]> {
  const response = await fetch('/api/books')
  if (!response.ok) {
    throw new Error('Failed to load current books')
  }
  return response.json()
}
