import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'

const mockBooks = [
  {
    id: 1,
    detection_id: 42,
    title: 'The Fellowship of the Ring',
    author: 'J.R.R. Tolkien',
  },
  {
    id: 2,
    detection_id: 43,
    title: 'The Two Towers',
    author: 'J.R.R. Tolkien',
  },
]

describe('App', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('fetches the current books list and renders entries', async () => {
    const fetchResponse = {
      ok: true,
      json: async () => mockBooks,
    } as Response

    const fetchStub = vi.fn(() => Promise.resolve(fetchResponse))
    vi.stubGlobal('fetch', fetchStub)

    render(<App />)

    expect(await screen.findByText(/current bookshelf/i)).toBeInTheDocument()
    expect(await screen.findByText('The Fellowship of the Ring')).toBeInTheDocument()
    expect(await screen.findAllByText('J.R.R. Tolkien')).toHaveLength(2)

    expect(fetchStub).toHaveBeenCalledWith('/api/books')
  })

  it('shows an error card when fetching books fails', async () => {
    const fetchStub = vi.fn(() =>
      Promise.resolve({ ok: false, statusText: 'boom' } as Response),
    )
    vi.stubGlobal('fetch', fetchStub)

    render(<App />)

    expect(await screen.findByText(/current bookshelf/i)).toBeInTheDocument()
    expect(await screen.findByText(/failed to load current books/i)).toBeInTheDocument()
  })

  it('uploads an image scan and shows the pending draft books', async () => {
    const reviewBooks = [
      { title: 'The Midnight Library', author: 'Matt Haig' },
      { title: 'The Catcher in the Rye', author: 'J.D. Salinger' },
    ]

    const fetchStub = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>((input) => {
      if (input === '/api/books') {
        const response = {
          ok: true,
          json: async () => [
            {
              id: 1,
              detection_id: 1,
              title: 'Static Book',
              author: 'Static Author',
            },
          ],
        } as Response
        return Promise.resolve(response)
      }

      if (input === '/api/chat') {
        const response = {
          ok: true,
          json: async () => ({ draft_id: 'draft-1', books: reviewBooks }),
        } as Response
        return Promise.resolve(response)
      }

      return Promise.reject(new Error(`Unexpected fetch call: ${input}`))
    })

    vi.stubGlobal('fetch', fetchStub)

    const user = userEvent.setup()
    render(<App />)

    expect(await screen.findByText(/current bookshelf/i)).toBeInTheDocument()

    const messageInput = screen.getByLabelText(/message/i)
    await user.type(messageInput, 'Identify these books, please')

    const imageInput = screen.getByLabelText(/attach image/i)
    const file = new File(['image-data'], 'shelf.jpg', { type: 'image/jpeg' })
    await user.upload(imageInput, file)

    await user.click(screen.getByRole('button', { name: /scan shelf/i }))

    const reviewHeading = await screen.findByRole('heading', { name: /review draft/i })
    expect(reviewHeading).toBeInTheDocument()
    const titleInput = await screen.findByLabelText('Title for book 1')
    expect(titleInput).toHaveValue('The Midnight Library')
    const authorInput = screen.getByLabelText('Author for book 1')
    expect(authorInput).toHaveValue('Matt Haig')

    const chatCall = fetchStub.mock.calls.find(([url]) => url === '/api/chat')
    expect(chatCall).toBeDefined()
    const requestInit = chatCall![1] as RequestInit | undefined
    expect(requestInit).toHaveProperty('method', 'POST')
    const formData = requestInit?.body as FormData
    expect(formData.get('message')).toBe('Identify these books, please')
    expect(formData.get('image')).toBe(file)
  })

  it('sends edited books to persist and refreshes the list', async () => {
    const initialBooks = [
      {
        id: 1,
        detection_id: 1,
        title: 'Initial Book',
        author: 'Initial Author',
      },
    ]

    const refreshedBooks = [
      {
        id: 2,
        detection_id: 99,
        title: 'Persisted Volume',
        author: 'Persisted Author',
      },
    ]

    const draftBooks = [{ title: 'Draft Book', author: 'Draft Author' }]
    let bookFetchCount = 0
    let persistRequestInit: RequestInit | undefined

    const fetchStub = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>((input, init) => {
      if (input === '/api/books') {
        bookFetchCount += 1
        const response = {
          ok: true,
          json: async () => (bookFetchCount === 1 ? initialBooks : refreshedBooks),
        } as Response
        return Promise.resolve(response)
      }

      if (input === '/api/chat') {
        const response = {
          ok: true,
          json: async () => ({ draft_id: 'draft-1', books: draftBooks }),
        } as Response
        return Promise.resolve(response)
      }

      if (input === '/api/drafts/draft-1/persist') {
        persistRequestInit = init
        const response = { ok: true, json: async () => ({ detection_id: 101 }) } as Response
        return Promise.resolve(response)
      }

      return Promise.reject(new Error(`Unexpected fetch: ${input}`))
    })

    vi.stubGlobal('fetch', fetchStub)

    const user = userEvent.setup()
    render(<App />)

    expect(await screen.findByText('Initial Book')).toBeInTheDocument()

    const imageInput = screen.getByLabelText(/attach image/i)
    const file = new File(['image'], 'shelf.jpg', { type: 'image/jpeg' })
    await user.upload(imageInput, file)
    await user.click(screen.getByRole('button', { name: /scan shelf/i }))

    const titleInput = await screen.findByLabelText('Title for book 1')
    const authorInput = screen.getByLabelText('Author for book 1')
    await user.clear(titleInput)
    await user.type(titleInput, 'Edited Title')
    await user.clear(authorInput)
    await user.type(authorInput, 'Edited Author')

    await user.click(screen.getByRole('button', { name: /^Persist$/i }))

    expect(await screen.findByText('Persisted Volume')).toBeInTheDocument()
    expect(await screen.findByText(/Persisted Author/i)).toBeInTheDocument()

    const persistCalls = fetchStub.mock.calls.filter(([url]) => url === '/api/drafts/draft-1/persist')
    expect(persistCalls).toHaveLength(1)
    expect(persistRequestInit).toBeDefined()
    expect(persistRequestInit).toHaveProperty('method', 'POST')
    const persistedPayload = JSON.parse(persistRequestInit?.body as string)
    expect(persistedPayload).toEqual({ books: [{ title: 'Edited Title', author: 'Edited Author' }] })

    const bookCalls = fetchStub.mock.calls.filter(([url]) => url === '/api/books')
    expect(bookCalls).toHaveLength(2)
  })

  it('renders persist error when backend rejects the draft persist request', async () => {
    const draftBooks = [{ title: 'Draft Book', author: 'Draft Author' }]
    let persistRequestInit: RequestInit | undefined

    const fetchStub = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>((input, init) => {
      if (input === '/api/books') {
        const response = {
          ok: true,
          json: async () => [],
        } as Response
        return Promise.resolve(response)
      }

      if (input === '/api/chat') {
        const response = {
          ok: true,
          json: async () => ({ draft_id: 'draft-1', books: draftBooks }),
        } as Response
        return Promise.resolve(response)
      }

      if (input === '/api/drafts/draft-1/persist') {
        persistRequestInit = init
        const response = { ok: false, statusText: 'oops' } as Response
        return Promise.resolve(response)
      }

      return Promise.reject(new Error(`Unexpected fetch: ${input}`))
    })

    vi.stubGlobal('fetch', fetchStub)

    const user = userEvent.setup()
    render(<App />)

    const imageInput = await screen.findByLabelText(/attach image/i)
    const file = new File(['image'], 'shelf.jpg', { type: 'image/jpeg' })
    await user.upload(imageInput, file)
    await user.click(screen.getByRole('button', { name: /scan shelf/i }))

    await user.click(screen.getByRole('button', { name: /^Persist$/i }))

    expect(await screen.findByText(/unable to persist the draft/i)).toBeInTheDocument()
    expect(persistRequestInit).toBeDefined()
  })
})
