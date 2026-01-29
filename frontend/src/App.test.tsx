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
    expect(await screen.findByText(/Detection #42/i)).toBeInTheDocument()
    expect(await screen.findAllByText('J.R.R. Tolkien')).toHaveLength(2)

    expect(fetchStub).toHaveBeenCalledWith('/api/books')
  })

  it('uploads an image scan and shows the pending draft books', async () => {
    const reviewBooks = [
      { title: 'The Midnight Library', author: 'Matt Haig' },
      { title: 'The Catcher in the Rye', author: 'J.D. Salinger' },
    ]

    const fetchStub = vi.fn((input) => {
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
    expect(await screen.findByText('The Midnight Library')).toBeInTheDocument()
    expect(await screen.findByText(/Matt Haig/i)).toBeInTheDocument()

    const chatCall = fetchStub.mock.calls.find(([url]) => url === '/api/chat')
    expect(chatCall).toBeDefined()
    const requestInit = chatCall![1]
    expect(requestInit).toHaveProperty('method', 'POST')
    const formData = requestInit?.body as FormData
    expect(formData.get('message')).toBe('Identify these books, please')
    expect(formData.get('image')).toBe(file)
  })
})
