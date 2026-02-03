import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import type { DetectedBook } from './types'

const mockBooks = [
  {
    id: 1,
    title: 'The Fellowship of the Ring',
    author: 'J.R.R. Tolkien',
    status: 'reading',
  },
]

describe('App', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('fetches and renders books', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          json: async () => mockBooks,
        } as Response),
      ),
    )

    render(<App />)
    expect(await screen.findByText('The Fellowship of the Ring')).toBeInTheDocument()
  })

  it('performs a scan and shows review button', async () => {
    const user = userEvent.setup()
    const fetchStub = vi.fn().mockImplementation((url) => {
      if (url === '/api/books') return Promise.resolve({ ok: true, json: async () => [] })
      if (url === '/api/assistant')
        return Promise.resolve({
          ok: true,
          json: async () => ({
            draft_id: 'd1',
            conversation_id: 'c1',
            messages: [
              { role: 'user', content: 'hello' },
              { role: 'assistant', content: 'books found' },
            ],
            books: [{ title: 'New Book', author: 'New Author' }],
          }),
        })
      return Promise.resolve({ ok: true, json: async () => ({}) })
    })
    vi.stubGlobal('fetch', fetchStub)

    render(<App />)

    // Type message
    const input = screen.getByPlaceholderText(/Describe the image/i)
    await user.type(input, 'hello')

    // Attach image - manually populating files to bypass userEvent.upload flakiness with hidden inputs
    const file = new File(['test'], 'test.jpg', { type: 'image/jpeg' })
    const fileInput = screen.getByLabelText(/Attach images/i)
    Object.defineProperty(fileInput, 'files', {
      value: [file],
      configurable: true,
    })
    fireEvent.change(fileInput)

    // Send
    const sendBtn = screen.getByRole('button', { name: /✈️/i })
    await user.click(sendBtn)

    // Check assistant response
    expect(await screen.findByText('books found')).toBeInTheDocument()

    // Check review button
    const reviewBtn = await screen.findByRole('button', { name: /Review & Save/i })
    expect(reviewBtn).toBeInTheDocument()
  })

  it('can edit and save books', async () => {
    const user = userEvent.setup()
    let persistedBooks: DetectedBook[] = []

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url, init) => {
        if (url === '/api/books') return Promise.resolve({ ok: true, json: async () => [] })
        if (url === '/api/assistant')
          return Promise.resolve({
            ok: true,
            json: async () => ({
              draft_id: 'd1',
              messages: [{ role: 'assistant', content: 'review me' }],
              books: [{ title: 'Old Title', author: 'Old Author' }],
            }),
          })
        if (url.includes('/persist')) {
          persistedBooks = JSON.parse(init.body).books
          return Promise.resolve({ ok: true, json: async () => ({}) })
        }
        return Promise.resolve({ ok: true, json: async () => ({}) })
      }),
    )

    render(<App />)

    // Trigger scan
    await user.type(screen.getByPlaceholderText(/Describe the image/i), 'scan')
    const file = new File(['test'], 'test.jpg', { type: 'image/jpeg' })
    const fileInput = screen.getByLabelText(/Attach images/i)
    Object.defineProperty(fileInput, 'files', {
      value: [file],
      configurable: true,
    })
    fireEvent.change(fileInput)
    await user.click(screen.getByRole('button', { name: /✈️/i }))

    // Open modal
    await user.click(await screen.findByRole('button', { name: /Review & Save/i }))

    // Edit Title
    const titleInput = await screen.findAllByLabelText(/Title/i)
    await user.clear(titleInput[0])
    await user.type(titleInput[0], 'Fresh Title')

    // Save
    await user.click(screen.getByRole('button', { name: /Save to Library/i }))

    // Verify modal closed
    await waitFor(() => {
      expect(screen.queryByText('Review & Save')).not.toBeInTheDocument()
    })

    expect(persistedBooks[0].title).toBe('Fresh Title')
  })
})
