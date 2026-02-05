import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { ThemeProvider } from './theme'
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

  const renderApp = () =>
    render(
      <ThemeProvider>
        <App />
      </ThemeProvider>,
    )

  it('renders the editorial hero copy', () => {
    renderApp()
    expect(screen.getByRole('heading', { name: /current bookshelf/i })).toBeInTheDocument()
    expect(screen.getByText(/agentic chat/i)).toBeInTheDocument()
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

    renderApp()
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

    renderApp()

    // Type message
    const input = screen.getByPlaceholderText(/Ask a question or scan a shelf/i)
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

  it('submits text-only prompts without uploads', async () => {
    const user = userEvent.setup()
    const assistantResponse = {
      draft_id: '',
      conversation_id: 'text-only',
      messages: [
        { role: 'user', content: 'Hello' },
        { role: 'assistant', content: 'I heard you' },
      ],
      books: [],
      tool_logs: [],
    }

    const fetchStub = vi.fn().mockImplementation((url) => {
      if (url === '/api/books') return Promise.resolve({ ok: true, json: async () => [] })
      if (url === '/api/assistant')
        return Promise.resolve({ ok: true, json: async () => assistantResponse })
      return Promise.resolve({ ok: true, json: async () => ({}) })
    })
    vi.stubGlobal('fetch', fetchStub)

    renderApp()

    await user.type(screen.getByPlaceholderText(/Ask a question or scan a shelf/i), 'Hello world')
    await user.click(screen.getByRole('button', { name: /✈️/i }))

    expect(await screen.findByText('I heard you')).toBeInTheDocument()

    const assistantCall = fetchStub.mock.calls.find((call) => call[0] === '/api/assistant')
    expect(assistantCall).toBeDefined()
    const formData = assistantCall![1].body as FormData
    expect(formData.get('message')).toBe('Hello world')
    expect(formData.has('images')).toBe(false)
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

    renderApp()

    // Trigger scan
    await user.type(screen.getByPlaceholderText(/Ask a question or scan a shelf/i), 'scan')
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
