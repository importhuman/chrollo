export interface BookRow {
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
