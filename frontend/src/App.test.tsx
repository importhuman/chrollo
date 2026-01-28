import { render, screen } from '@testing-library/react'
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
})
