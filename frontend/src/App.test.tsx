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
    metadata: {
      status: 'reading',
      tags: [],
    },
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

  it('renders the chat hero copy', () => {
    renderApp()
    expect(screen.getByRole('heading', { name: /how can i help you today\?/i })).toBeInTheDocument()
  })

  it('exposes accessible names for icon-only actions', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          json: async () => [],
        } as Response),
      ),
    )

    renderApp()

    await user.click(screen.getByRole('button', { name: /expand sidebar/i }))

    expect(screen.getByRole('button', { name: /toggle theme/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /send message/i })).toBeInTheDocument()
  })

  it('exposes an explicit accessible name for creating a conversation', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          json: async () => [],
        } as Response),
      ),
    )

    renderApp()
    await user.click(screen.getByRole('button', { name: /expand sidebar/i }))

    expect(screen.getByRole('button', { name: /start new conversation/i })).toBeInTheDocument()
  })

  it('uses focus-visible styling on interactive form controls', async () => {
    const fetchStub = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: async () => [],
      } as Response),
    )
    vi.stubGlobal(
      'fetch',
      fetchStub,
    )

    renderApp()
    await waitFor(() => expect(fetchStub).toHaveBeenCalled())

    const promptInput = screen.getByLabelText(/prompt input/i)
    expect(promptInput.className).toContain('focus-visible:outline-none')

    const sidebarToggle = screen.getByRole('button', { name: /expand sidebar/i })
    fireEvent.click(sidebarToggle)
    const openReviewButton = screen.getByRole('button', { name: /start new conversation/i })
    expect(openReviewButton.className).toContain('focus-visible:ring-2')
  })

  it('uses app-controlled tooltip metadata instead of native title for attachments', async () => {
    const fetchStub = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: async () => [],
      } as Response),
    )
    vi.stubGlobal(
      'fetch',
      fetchStub,
    )

    renderApp()
    await waitFor(() => expect(fetchStub).toHaveBeenCalled())

    const attachIcon = screen.getByText('📎')
    const attachControl = attachIcon.closest('label')

    expect(attachControl).not.toBeNull()
    expect(attachControl).toHaveAttribute('data-tooltip', 'Attach images')
    expect(attachControl).not.toHaveAttribute('title')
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
    const sendBtn = screen.getByRole('button', { name: /send message/i })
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
    await user.click(screen.getByRole('button', { name: /send message/i }))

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
    await user.click(screen.getByRole('button', { name: /send message/i }))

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
