import { describe, expect, it, vi, beforeEach } from 'vitest'

const createResponse = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

describe('api', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
    vi.mocked(fetch).mockResolvedValue(createResponse({}))
  })

  describe('updateBook', () => {
    it('calls PUT /api/books/:id with correct payload', async () => {
      const { updateBook } = await import('./api')
      vi.mocked(fetch).mockResolvedValue(createResponse({ id: 1, title: 'Updated' }))

      await updateBook(1, {
        title: 'Updated Title',
        author: 'Author',
        metadata: { reading_status: 'reading', tags: ['tag1'], genres: [] },
      })

      expect(fetch).toHaveBeenCalledWith(
        '/api/books/1',
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({
            title: 'Updated Title',
            author: 'Author',
            isbn: null,
            notes: null,
            reading_status: 'reading',
            tags: ['tag1'],
            genres: [],
          }),
        }),
      )
    })

    it('throws on failure', async () => {
      const { updateBook } = await import('./api')
      vi.mocked(fetch).mockResolvedValue(createResponse({}, 500))

      await expect(updateBook(1, { title: 'Test', author: 'Author' })).rejects.toThrow(
        'Failed to update book',
      )
    })
  })

  describe('deleteBook', () => {
    it('calls DELETE /api/books/:id', async () => {
      const { deleteBook } = await import('./api')
      vi.mocked(fetch).mockResolvedValue(createResponse({}))

      await deleteBook(1)

      expect(fetch).toHaveBeenCalledWith(
        '/api/books/1',
        expect.objectContaining({
          method: 'DELETE',
        }),
      )
    })

    it('throws on failure', async () => {
      const { deleteBook } = await import('./api')
      vi.mocked(fetch).mockResolvedValue(createResponse({}, 500))

      await expect(deleteBook(1)).rejects.toThrow('Failed to delete book')
    })
  })

  describe('deleteBooks', () => {
    it('calls DELETE /api/books with array of ids', async () => {
      const { deleteBooks } = await import('./api')
      vi.mocked(fetch).mockResolvedValue(createResponse({ deleted: 2 }))

      const deletedCount = await deleteBooks([1, 2])

      expect(fetch).toHaveBeenCalledWith(
        '/api/books',
        expect.objectContaining({
          method: 'DELETE',
          body: JSON.stringify({ ids: [1, 2] }),
        }),
      )

      expect(deletedCount).toBe(2)
    })
  })

  describe('updateBooksMetadata', () => {
    it('calls PATCH /api/books/bulk-metadata with operations', async () => {
      const { updateBooksMetadata } = await import('./api')
      vi.mocked(fetch).mockResolvedValue(createResponse([]))

      await updateBooksMetadata([1, 2], {
        add_tags: ['tag1'],
        remove_tags: ['old'],
        add_genres: ['fiction'],
        set_status: 'read',
      })

      expect(fetch).toHaveBeenCalledWith(
        '/api/books/bulk-metadata',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({
            book_ids: [1, 2],
            add_tags: ['tag1'],
            remove_tags: ['old'],
            add_genres: ['fiction'],
            remove_genres: [],
            set_status: 'read',
          }),
        }),
      )
    })
  })

  describe('createBook', () => {
    it('calls POST /api/books with correct payload', async () => {
      const { createBook } = await import('./api')
      vi.mocked(fetch).mockResolvedValue(createResponse({ id: 1, title: 'New Book' }))

      await createBook({
        title: 'New Book',
        author: 'Author',
        metadata: { reading_status: 'to read', tags: [], genres: [] },
      })

      expect(fetch).toHaveBeenCalledWith(
        '/api/books',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            title: 'New Book',
            author: 'Author',
            isbn: null,
            notes: null,
            reading_status: 'to read',
            tags: [],
            genres: [],
          }),
        }),
      )
    })
  })
})
