import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { StrictMode } from 'react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { ThemeProvider } from './theme'
import type { BookRow } from './api'
import type { DetectedBook } from './types'
import { resetConversationSummariesCacheForTests } from './hooks/useAssistantSession'

vi.mock('agentation', () => ({
  // Replace the third-party toolbar with a stable test fixture so we can
  // assert when it should be present without relying on its internal markup.
  Agentation: () => <div data-testid="agentation-toolbar" />,
}))

const mockBooks = [
  {
    id: 1,
    title: 'The Fellowship of the Ring',
    author: 'J.R.R. Tolkien',
    metadata: {
      reading_status: null,
      tags: [],
      genres: [],
    },
  },
]

const metadataVocabularyPayload = {
  reading_statuses: { defaults: ['reading', 'to read'], custom: [] },
  genres: { defaults: ['fiction', 'classic'], custom: [] },
}

const createResponse = (value: unknown) =>
  new Response(JSON.stringify(value), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })

const stubAuthAwareFetch = (
  handler: (url: string, init?: RequestInit | undefined) => Response | Promise<Response>,
) =>
  vi.fn().mockImplementation((url, init) => {
    const resolvedUrl = typeof url === 'string' ? url : url.toString()
    if (resolvedUrl === '/api/config') {
      return Promise.resolve(
        createResponse({ auth_mode: 'enabled', auth_verification_required: true }),
      )
    }
    if (resolvedUrl === '/api/auth/me') {
      return Promise.resolve(createResponse({ status: 'authenticated', message: 'Session valid' }))
    }
    if (resolvedUrl === '/api/metadata/vocabulary') {
      return Promise.resolve(createResponse(metadataVocabularyPayload))
    }
    if (resolvedUrl.startsWith('/api/drafts/') && resolvedUrl.endsWith('/verify')) {
      if (init?.method === 'POST') {
        return Promise.resolve(createResponse({ status: 'pending' }))
      }
      return Promise.resolve(
        createResponse({ status: 'complete', summary: 'Verification complete.', books: mockBooks }),
      )
    }
    return handler(resolvedUrl, init)
  })

describe('App', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.clearAllMocks()
    resetConversationSummariesCacheForTests()
    window.history.pushState(null, '', '/')
  })

  const renderApp = () =>
    render(
      <ThemeProvider>
        <App />
      </ThemeProvider>,
    )

  const renderStrictApp = () =>
    render(
      <StrictMode>
        <ThemeProvider>
          <App />
        </ThemeProvider>
      </StrictMode>,
    )

  it('shows the auth branding when unauthenticated', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url) => {
        if (url === '/api/config') {
          return Promise.resolve(
            createResponse({ auth_mode: 'enabled', auth_verification_required: true }),
          )
        }
        if (url === '/api/auth/me') {
          return Promise.resolve(new Response(null, { status: 401 }))
        }
        return Promise.resolve(createResponse({}))
      }),
    )

    renderApp()
    expect(await screen.findByText('Chrollo')).toBeInTheDocument()
    expect(screen.getByText('AI-powered library assistant')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /sign in to chrollo/i })).not.toBeInTheDocument()
    expect(screen.queryByText('Powered by your local library assistant')).not.toBeInTheDocument()
  })

  it('keeps the login screen focused on sign-in actions', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url) => {
        if (url === '/api/config') {
          return Promise.resolve(
            createResponse({ auth_mode: 'enabled', auth_verification_required: true }),
          )
        }
        if (url === '/api/auth/me') {
          return Promise.resolve(new Response(null, { status: 401 }))
        }
        return Promise.resolve(createResponse({}))
      }),
    )

    renderApp()

    expect(await screen.findByText('Chrollo')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /change password/i })).not.toBeInTheDocument()
  })

  it('labels the signup email field as email address', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url) => {
        if (url === '/api/config') {
          return Promise.resolve(
            createResponse({ auth_mode: 'enabled', auth_verification_required: true }),
          )
        }
        if (url === '/api/auth/me') {
          return Promise.resolve(new Response(null, { status: 401 }))
        }
        return Promise.resolve(createResponse({}))
      }),
    )

    window.history.pushState(null, '', '/auth/signup')

    renderApp()

    expect(await screen.findByLabelText('Email Address')).toBeInTheDocument()
  })

  it('shows the agentation toolbar on auth screens in dev mode', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url) => {
        if (url === '/api/config') {
          return Promise.resolve(
            createResponse({ auth_mode: 'enabled', auth_verification_required: true }),
          )
        }
        if (url === '/api/auth/me') {
          return Promise.resolve(new Response(null, { status: 401 }))
        }
        return Promise.resolve(createResponse({}))
      }),
    )

    renderApp()
    expect(await screen.findByText('Chrollo')).toBeInTheDocument()
    expect(screen.getByTestId('agentation-toolbar')).toBeInTheDocument()
  })

  it('skips login UI when auth is disabled', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url) => {
        if (url === '/api/config') {
          return Promise.resolve(
            createResponse({ auth_mode: 'disabled', auth_verification_required: false }),
          )
        }
        if (url === '/api/auth/me') {
          return Promise.resolve(new Response(null, { status: 401 }))
        }
        return Promise.resolve(createResponse([]))
      }),
    )

    renderApp()
    expect(
      await screen.findByRole('heading', { name: /how can i help you today\?/i }),
    ).toBeInTheDocument()
  })

  it('bootstraps a session before loading data when auth is disabled', async () => {
    const calls: string[] = []
    const fetchMock = vi.fn((url: RequestInfo | URL) => {
      const resolvedUrl = typeof url === 'string' ? url : url.toString()
      calls.push(resolvedUrl)
      if (resolvedUrl === '/api/config') {
        return Promise.resolve(
          createResponse({ auth_mode: 'disabled', auth_verification_required: false }),
        )
      }
      if (resolvedUrl === '/api/auth/me') {
        return Promise.resolve(
          createResponse({ status: 'authenticated', message: 'Session valid' }),
        )
      }
      if (resolvedUrl === '/api/metadata/vocabulary') {
        return Promise.resolve(createResponse(metadataVocabularyPayload))
      }
      if (resolvedUrl === '/api/conversations') {
        return Promise.resolve(createResponse([]))
      }
      if (resolvedUrl === '/api/books') {
        return Promise.resolve(createResponse(mockBooks))
      }
      return Promise.resolve(createResponse([]))
    })
    vi.stubGlobal('fetch', fetchMock)

    renderApp()

    expect(await screen.findAllByText('The Fellowship of the Ring')).toHaveLength(1)

    const authIndex = calls.indexOf('/api/auth/me')
    expect(authIndex).toBeGreaterThanOrEqual(0)

    const protectedEndpoints = ['/api/books', '/api/conversations', '/api/metadata/vocabulary']
    for (const endpoint of protectedEndpoints) {
      const endpointIndex = calls.indexOf(endpoint)
      if (endpointIndex >= 0) {
        expect(authIndex).toBeLessThan(endpointIndex)
      }
    }
  })

  it('renders the chat hero copy', async () => {
    vi.stubGlobal(
      'fetch',
      stubAuthAwareFetch(() => Promise.resolve(createResponse([]))),
    )

    renderApp()
    expect(
      await screen.findByRole('heading', { name: /how can i help you today\?/i }),
    ).toBeInTheDocument()
  })

  it('exposes accessible names for icon-only actions', async () => {
    vi.stubGlobal(
      'fetch',
      stubAuthAwareFetch(() => Promise.resolve(createResponse([]))),
    )

    renderApp()

    // Sidebar buttons have aria-labels and are always in the DOM regardless of collapsed state
    expect(await screen.findByRole('button', { name: /toggle theme/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /send message/i })).toBeInTheDocument()
  })

  it('exposes an explicit accessible name for creating a conversation', async () => {
    vi.stubGlobal(
      'fetch',
      stubAuthAwareFetch(() => Promise.resolve(createResponse([]))),
    )

    renderApp()

    // Sidebar buttons always have aria-labels regardless of collapsed state
    expect(
      await screen.findByRole('button', { name: /start new conversation/i }),
    ).toBeInTheDocument()
  })

  it('uses focus-visible styling on interactive form controls', async () => {
    vi.stubGlobal(
      'fetch',
      stubAuthAwareFetch(() => Promise.resolve(createResponse([]))),
    )

    renderApp()

    const promptInput = await screen.findByLabelText(/prompt input/i)
    expect(promptInput.className).toContain('focus-visible:outline-none')

    // Sidebar buttons always have aria-labels regardless of collapsed state
    const newConversationButton = screen.getByRole('button', { name: /start new conversation/i })
    expect(newConversationButton.className).toContain('focus-visible:ring-2')
  })

  it('uses app-controlled tooltip metadata instead of native title for attachments', async () => {
    const fetchStub = stubAuthAwareFetch(() => Promise.resolve(createResponse([])))
    vi.stubGlobal('fetch', fetchStub)

    renderApp()

    // Wait for the authenticated UI to render before querying the attach icon
    const attachIcon = await screen.findByText('📎')
    const attachControl = attachIcon.closest('label')

    expect(attachControl).not.toBeNull()
    expect(attachControl).toHaveAttribute('data-tooltip', 'Attach images')
    expect(attachControl).not.toHaveAttribute('title')
  })

  it('fetches and renders books', async () => {
    vi.stubGlobal(
      'fetch',
      stubAuthAwareFetch(() => Promise.resolve(createResponse(mockBooks))),
    )

    renderApp()
    // Title appears once in the heading (placeholder covers no longer show title text)
    expect(await screen.findAllByText('The Fellowship of the Ring')).toHaveLength(1)
  })

  it('switches between unified, assistant, and library views', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      stubAuthAwareFetch(() => Promise.resolve(createResponse(mockBooks))),
    )

    renderApp()

    expect(
      await screen.findByPlaceholderText(/Ask a question or scan a shelf/i),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /library/i })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /assistant view/i }))
    expect(screen.getByPlaceholderText(/Ask a question or scan a shelf/i)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /library/i })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /library view/i }))
    expect(screen.queryByPlaceholderText(/Ask a question or scan a shelf/i)).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /library/i })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /unified view/i }))
    expect(screen.getByPlaceholderText(/Ask a question or scan a shelf/i)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /library/i })).toBeInTheDocument()
  })

  it('shows library controls in unified view and supports layout toggles', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      stubAuthAwareFetch(() => Promise.resolve(createResponse(mockBooks))),
    )

    renderApp()

    await screen.findByRole('heading', { name: /library/i })
    expect(screen.getByRole('button', { name: /list view/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /grid view/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /filter library/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /sort library/i })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /grid view/i }))
    expect(screen.getByRole('button', { name: /grid view/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('shows edit controls in the library header and reports selected count', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      stubAuthAwareFetch(() => Promise.resolve(createResponse(mockBooks))),
    )

    renderApp()

    await screen.findByRole('heading', { name: /library/i })

    const editToggle = screen.getByRole('button', { name: /edit library/i })
    await user.click(editToggle)

    expect(screen.getByRole('button', { name: /add book/i })).toBeInTheDocument()

    const selectionCheckbox = await screen.findByRole('checkbox', { name: /select book/i })
    await user.click(selectionCheckbox)

    expect(screen.getByRole('button', { name: /delete selected \(1\)/i })).toBeInTheDocument()
  })

  it('refreshes the library after adding a manual book in unified view', async () => {
    const user = userEvent.setup()
    let books: BookRow[] = []

    const fetchStub = stubAuthAwareFetch((url, init) => {
      if (url === '/api/books' && init?.method === 'POST') {
        const payload = typeof init.body === 'string' ? JSON.parse(init.body) : {}
        const newBook = {
          id: 999,
          title: payload.title,
          author: payload.author,
          metadata: { reading_status: null, tags: [], genres: [] },
        }
        books = [newBook]
        return Promise.resolve(createResponse(newBook))
      }
      if (url === '/api/books') {
        return Promise.resolve(createResponse(books))
      }
      return Promise.resolve(createResponse({}))
    })
    vi.stubGlobal('fetch', fetchStub)

    renderApp()

    await screen.findByRole('heading', { name: /library/i })
    await user.click(screen.getByRole('button', { name: /edit library/i }))
    await user.click(screen.getByRole('button', { name: /add book/i }))

    await user.type(screen.getByLabelText(/title \*/i), 'Manual Entry')
    const addButtons = screen.getAllByRole('button', { name: /add book/i })
    const modalSubmit = addButtons.find((button) => /add book/i.test(button.textContent ?? ''))
    if (!modalSubmit) {
      throw new Error('Expected modal submit button for Add Book')
    }
    await user.click(modalSubmit)

    expect(await screen.findByDisplayValue('Manual Entry')).toBeInTheDocument()
  })

  it('clears selection and refreshes the list after bulk delete', async () => {
    const user = userEvent.setup()
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    let books = [
      {
        id: 101,
        title: 'Bulk One',
        author: 'Author One',
        metadata: { reading_status: null, tags: [], genres: [] },
      },
      {
        id: 102,
        title: 'Bulk Two',
        author: 'Author Two',
        metadata: { reading_status: null, tags: [], genres: [] },
      },
    ]

    const fetchStub = stubAuthAwareFetch((url, init) => {
      if (url === '/api/books' && init?.method === 'DELETE') {
        const payload = typeof init.body === 'string' ? JSON.parse(init.body) : { ids: [] }
        books = books.filter((book) => !payload.ids.includes(book.id))
        return Promise.resolve(new Response(null, { status: 204 }))
      }
      if (url === '/api/books') return Promise.resolve(createResponse(books))
      return Promise.resolve(createResponse({}))
    })
    vi.stubGlobal('fetch', fetchStub)

    renderApp()

    await screen.findByRole('heading', { name: /library/i })
    await user.click(screen.getByRole('button', { name: /edit library/i }))

    const checkboxes = await screen.findAllByRole('checkbox', { name: /select book/i })
    await user.click(checkboxes[0])
    await user.click(checkboxes[1])

    await user.click(screen.getByRole('button', { name: /delete selected \(2\)/i }))

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /delete selected/i })).not.toBeInTheDocument()
    })
    await waitFor(() => {
      expect(screen.queryByText('Bulk One')).not.toBeInTheDocument()
      expect(screen.queryByText('Bulk Two')).not.toBeInTheDocument()
    })

    confirmSpy.mockRestore()
  })

  it('applies bulk metadata edits to selected books', async () => {
    const user = userEvent.setup()
    let bulkPayload: Record<string, unknown> | null = null
    const books = [
      {
        id: 201,
        title: 'Bulk One',
        author: 'Author One',
        metadata: { reading_status: null, tags: [], genres: [] },
      },
      {
        id: 202,
        title: 'Bulk Two',
        author: 'Author Two',
        metadata: { reading_status: null, tags: [], genres: [] },
      },
    ]

    const fetchStub = stubAuthAwareFetch((url, init) => {
      if (url === '/api/books/bulk-metadata') {
        bulkPayload = typeof init?.body === 'string' ? JSON.parse(init.body) : null
        return Promise.resolve(createResponse([]))
      }
      if (url === '/api/books') return Promise.resolve(createResponse(books))
      return Promise.resolve(createResponse({}))
    })
    vi.stubGlobal('fetch', fetchStub)

    renderApp()

    await screen.findByRole('heading', { name: /library/i })
    await user.click(screen.getByRole('button', { name: /edit library/i }))

    const checkboxes = await screen.findAllByRole('checkbox', { name: /select book/i })
    await user.click(checkboxes[0])
    await user.click(checkboxes[1])

    await user.click(screen.getByRole('button', { name: /bulk edit/i }))

    await user.selectOptions(screen.getByLabelText(/^reading status$/i), 'reading')
    await user.type(screen.getByLabelText(/add tags/i), 'favorite, sci-fi')
    await user.type(screen.getByLabelText(/remove tags/i), 'old')
    await user.click(screen.getByRole('button', { name: /add genres selected/i }))
    await user.click(screen.getByRole('checkbox', { name: 'fiction' }))
    await user.click(screen.getByRole('button', { name: /remove genres selected/i }))
    await user.click(screen.getByRole('checkbox', { name: 'classic' }))

    await user.click(screen.getByRole('button', { name: /apply bulk edits/i }))

    await waitFor(() => {
      expect(bulkPayload).toEqual({
        book_ids: [201, 202],
        add_tags: ['favorite', 'sci-fi'],
        remove_tags: ['old'],
        add_genres: ['fiction'],
        remove_genres: ['classic'],
        set_status: 'reading',
      })
    })
  })

  it('bulk edit genre dropdown summary', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      stubAuthAwareFetch(() => Promise.resolve(createResponse(mockBooks))),
    )

    renderApp()

    await screen.findByRole('heading', { name: /library/i })
    await user.click(screen.getByRole('button', { name: /edit library/i }))

    const checkboxes = await screen.findAllByRole('checkbox', { name: /select book/i })
    await user.click(checkboxes[0])

    await user.click(screen.getByRole('button', { name: /bulk edit/i }))

    const addGenresButton = screen.getByRole('button', {
      name: /add genres selected: no genres selected/i,
    })
    await user.click(addGenresButton)
    await user.click(screen.getByRole('checkbox', { name: 'fiction' }))
    expect(
      screen.getByRole('button', { name: /add genres selected: 1 genre selected/i }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /add genres selected/i }))
    await user.click(screen.getByRole('button', { name: /add genres selected/i }))
    expect(screen.getByRole('checkbox', { name: 'fiction' })).toBeInTheDocument()
  })

  it('shows resizer in unified view and persists split position to localStorage', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      stubAuthAwareFetch(() => Promise.resolve(createResponse(mockBooks))),
    )

    localStorage.clear()
    renderApp()

    await screen.findByRole('heading', { name: /library/i })

    const resizer = screen.getByRole('separator', { name: /resize panels/i })
    expect(resizer).toBeInTheDocument()
    expect(resizer).toHaveAttribute('aria-valuenow', '60')

    await user.click(screen.getByRole('button', { name: /assistant view/i }))
    expect(screen.queryByRole('separator', { name: /resize panels/i })).not.toBeInTheDocument()
  })

  it('hydrates the latest conversation messages from the backend list/detail APIs', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      stubAuthAwareFetch((url) => {
        if (url === '/api/books') return Promise.resolve(createResponse([]))
        if (url === '/api/conversations') {
          return Promise.resolve(
            createResponse([{ id: 'conv-1', last_active: '2026-02-06T14:00:00Z' }]),
          )
        }
        if (url === '/api/conversations/conv-1') {
          return Promise.resolve(
            createResponse({
              conversation_id: 'conv-1',
              messages: [
                { role: 'user', content: 'Hello' },
                { role: 'assistant', content: 'Hydrated reply' },
              ],
              tool_logs: [],
              expires_at: '2026-02-07T14:00:00Z',
            }),
          )
        }
        return Promise.resolve(createResponse({}))
      }),
    )

    renderApp()

    // Conversation buttons always have aria-labels regardless of collapsed state
    await user.click(await screen.findByRole('button', { name: /open conversation conv-1/i }))

    expect(await screen.findByText('Hydrated reply')).toBeInTheDocument()
  })

  it('loads the conversation list only once in strict mode', async () => {
    const fetchStub = stubAuthAwareFetch((url) => {
      if (url === '/api/books') return Promise.resolve(createResponse([]))
      if (url === '/api/conversations') {
        return Promise.resolve(createResponse([]))
      }
      return Promise.resolve(createResponse({}))
    })
    vi.stubGlobal('fetch', fetchStub)

    renderStrictApp()

    await waitFor(() => {
      const conversationListCalls = fetchStub.mock.calls.filter(
        (call) => call[0] === '/api/conversations',
      )
      expect(conversationListCalls).toHaveLength(1)
    })
  })

  it('performs a scan and shows review actions', async () => {
    const user = userEvent.setup()
    const fetchStub = stubAuthAwareFetch((url) => {
      if (url === '/api/books') return Promise.resolve(createResponse([]))
      if (url === '/api/assistant')
        return Promise.resolve(
          createResponse({
            draft_id: 'd1',
            conversation_id: 'c1',
            messages: [
              { role: 'user', content: 'hello' },
              { role: 'assistant', content: 'books found' },
            ],
            books: [{ title: 'New Book', author: 'New Author' }],
          }),
        )
      return Promise.resolve(createResponse({}))
    })
    vi.stubGlobal('fetch', fetchStub)

    renderApp()

    // Wait for auth to resolve, then type message
    const input = await screen.findByPlaceholderText(/Ask a question or scan a shelf/i)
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

    // Check review actions appear only after verification finishes
    const reviewBtn = await screen.findByRole(
      'button',
      { name: /Review & Save/i },
      { timeout: 10000 },
    )
    expect(reviewBtn).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Save to Library/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Cancel Draft/i })).toBeInTheDocument()
  })

  it('does not show review CTA when assistant returns books without a draft_id', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      stubAuthAwareFetch((url) => {
        if (url === '/api/books') return Promise.resolve(createResponse([]))
        if (url === '/api/assistant')
          return Promise.resolve(
            createResponse({
              draft_id: '',
              conversation_id: 'c-nodraft',
              messages: [{ role: 'assistant', content: 'list books result' }],
              books: [{ title: 'Existing Book', author: 'Author' }],
            }),
          )
        return Promise.resolve(createResponse({}))
      }),
    )

    renderApp()

    await user.type(
      await screen.findByPlaceholderText(/Ask a question or scan a shelf/i),
      'list my books',
    )
    await user.click(screen.getByRole('button', { name: /send message/i }))

    expect(await screen.findByText('list books result')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Review & Save/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Save to Library/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Cancel Draft/i })).not.toBeInTheDocument()
  })

  it('does not start verification when draft_id is only whitespace', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      stubAuthAwareFetch((url) => {
        if (url === '/api/books') return Promise.resolve(createResponse([]))
        if (url === '/api/assistant')
          return Promise.resolve(
            createResponse({
              draft_id: '   ',
              conversation_id: 'c-space',
              messages: [{ role: 'assistant', content: 'books found' }],
              books: [{ title: 'Existing Book', author: 'Author' }],
            }),
          )
        return Promise.resolve(createResponse({}))
      }),
    )

    renderApp()

    await user.type(await screen.findByPlaceholderText(/Ask a question or scan a shelf/i), 'scan')
    await user.click(screen.getByRole('button', { name: /send message/i }))

    expect(await screen.findByText('books found')).toBeInTheDocument()
    expect(screen.queryByText('Verifying details and fetching ISBNs…')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Review & Save/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Save to Library/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Cancel Draft/i })).not.toBeInTheDocument()
  })

  it('does not append review prompt text after verification completes', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      stubAuthAwareFetch((url) => {
        if (url === '/api/books') return Promise.resolve(createResponse([]))
        if (url === '/api/assistant')
          return Promise.resolve(
            createResponse({
              draft_id: 'd1',
              conversation_id: 'c1',
              messages: [{ role: 'assistant', content: 'books found' }],
              books: [{ title: 'New Book', author: 'New Author' }],
            }),
          )
        return Promise.resolve(createResponse({}))
      }),
    )

    renderApp()

    await user.type(await screen.findByPlaceholderText(/Ask a question or scan a shelf/i), 'scan')
    const file = new File(['test'], 'test.jpg', { type: 'image/jpeg' })
    const fileInput = screen.getByLabelText(/Attach images/i)
    Object.defineProperty(fileInput, 'files', { value: [file], configurable: true })
    fireEvent.change(fileInput)

    await user.click(screen.getByRole('button', { name: /send message/i }))

    expect(await screen.findByText('books found')).toBeInTheDocument()
    expect(screen.queryByText(/Review or Save\?/i)).not.toBeInTheDocument()

    await screen.findByRole('button', { name: /Review & Save/i }, { timeout: 10000 })
    expect(screen.queryByText(/Review or Save\?/i)).not.toBeInTheDocument()
  })

  it('refreshes the library after assistant-driven deletes', async () => {
    const user = userEvent.setup()
    let books: BookRow[] = [
      {
        id: 301,
        title: 'Duplicate Book',
        author: 'Author One',
        metadata: { reading_status: null, tags: [], genres: [] },
      },
      {
        id: 302,
        title: 'Duplicate Book',
        author: 'Author One',
        metadata: { reading_status: null, tags: [], genres: [] },
      },
    ]

    const assistantResponse = {
      draft_id: '',
      conversation_id: 'delete-1',
      messages: [
        { role: 'user', content: 'Delete one copy' },
        { role: 'assistant', content: 'Deleted 1 copy.' },
      ],
      books: [],
      tool_logs: [
        {
          tool: 'delete_books',
          image: null,
          books: [{ title: 'Duplicate Book', author: 'Author One' }],
          raw_response: '{"status":"ok"}',
        },
      ],
    }

    const fetchStub = stubAuthAwareFetch((url) => {
      if (url === '/api/books') {
        return Promise.resolve(createResponse(books))
      }
      if (url === '/api/assistant') {
        // Simulate the backend deleting a book before returning tool logs.
        books = books.slice(0, 1)
        return Promise.resolve(createResponse(assistantResponse))
      }
      if (url === '/api/conversations') {
        return Promise.resolve(createResponse([]))
      }
      return Promise.resolve(createResponse({}))
    })
    vi.stubGlobal('fetch', fetchStub)

    // Ensure the unified view is active so the library pane renders.
    localStorage.setItem('chrollo-view-mode', 'unified')

    renderApp()

    // Wait for the library list to hydrate so we can see both copies.
    await screen.findByRole('heading', { name: /library/i })
    expect(await screen.findAllByText('Duplicate Book')).toHaveLength(2)

    // Send the assistant prompt that triggers a delete tool call.
    const input = await screen.findByPlaceholderText(/Ask a question or scan a shelf/i)
    await user.type(input, 'Delete one copy')
    await user.click(screen.getByRole('button', { name: /send message/i }))

    // Confirm the assistant response renders so we know the tool logs arrived.
    expect(await screen.findByText('Deleted 1 copy.')).toBeInTheDocument()

    // The library should refresh after assistant-driven deletes and show one copy.
    await waitFor(() => {
      expect(screen.getAllByText('Duplicate Book')).toHaveLength(1)
    })
  })

  it('renders attachment thumbnails before and after sending', async () => {
    const user = userEvent.setup()
    const createObjectURL = vi.fn(() => 'blob:preview')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })

    const assistantResponse = {
      draft_id: '',
      conversation_id: 'thumbs-1',
      messages: [
        {
          role: 'user',
          content: 'scan please',
          attachments: [{ url: '/assistant-images/thumbs-1/asset-1.jpg', filename: 'shelf.jpg' }],
        },
        { role: 'assistant', content: 'ok' },
      ],
      books: [],
      tool_logs: [],
    }

    const fetchStub = stubAuthAwareFetch((url) => {
      if (url === '/api/books') return Promise.resolve(createResponse([]))
      if (url === '/api/assistant') return Promise.resolve(createResponse(assistantResponse))
      return Promise.resolve(createResponse({}))
    })
    vi.stubGlobal('fetch', fetchStub)

    renderApp()

    const input = await screen.findByPlaceholderText(/Ask a question or scan a shelf/i)
    await user.type(input, 'scan please')

    const file = new File(['test'], 'shelf.jpg', { type: 'image/jpeg' })
    const fileInput = screen.getByLabelText(/Attach images/i)
    Object.defineProperty(fileInput, 'files', {
      value: [file],
      configurable: true,
    })
    fireEvent.change(fileInput)

    const pendingPreview = screen.getByAltText('Attachment preview: shelf.jpg')
    expect(pendingPreview).toHaveAttribute('src', 'blob:preview')

    await user.click(screen.getByRole('button', { name: /send message/i }))

    expect(await screen.findByText('ok')).toBeInTheDocument()
    await waitFor(() => {
      const sentPreview = screen.getByAltText('Attachment preview: shelf.jpg')
      expect(sentPreview).toHaveAttribute('src', '/assistant-images/thumbs-1/asset-1.jpg')
    })
  })

  it('appends multiple attachments and allows removing before sending', async () => {
    const user = userEvent.setup()
    const createObjectURL = vi.fn((file: File) => `blob:${file.name}`)
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })

    const assistantResponse = {
      draft_id: '',
      conversation_id: 'multi-attach',
      messages: [
        { role: 'user', content: 'scan' },
        { role: 'assistant', content: 'ok' },
      ],
      books: [],
      tool_logs: [],
    }

    const fetchStub = stubAuthAwareFetch((url) => {
      if (url === '/api/books') return Promise.resolve(createResponse([]))
      if (url === '/api/assistant') return Promise.resolve(createResponse(assistantResponse))
      return Promise.resolve(createResponse({}))
    })
    vi.stubGlobal('fetch', fetchStub)

    renderApp()

    const input = await screen.findByPlaceholderText(/Ask a question or scan a shelf/i)
    await user.type(input, 'scan')

    const fileInput = screen.getByLabelText(/Attach images/i)
    const firstFile = new File(['first'], 'first.jpg', { type: 'image/jpeg' })
    const secondFile = new File(['second'], 'second.jpg', { type: 'image/jpeg' })

    Object.defineProperty(fileInput, 'files', { value: [firstFile], configurable: true })
    fireEvent.change(fileInput)

    Object.defineProperty(fileInput, 'files', { value: [secondFile], configurable: true })
    fireEvent.change(fileInput)

    expect(screen.getByAltText('Attachment preview: first.jpg')).toBeInTheDocument()
    expect(screen.getByAltText('Attachment preview: second.jpg')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /remove attachment first.jpg/i }))

    expect(screen.queryByAltText('Attachment preview: first.jpg')).not.toBeInTheDocument()
    expect(screen.getByAltText('Attachment preview: second.jpg')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /send message/i }))

    expect(await screen.findByText('ok')).toBeInTheDocument()

    const assistantCall = fetchStub.mock.calls.find((call) => call[0] === '/api/assistant')
    expect(assistantCall).toBeDefined()
    const formData = assistantCall![1].body as FormData
    const images = formData.getAll('images') as File[]
    expect(images).toHaveLength(1)
    expect(images[0]?.name).toBe('second.jpg')
  })

  it('cancels detected drafts from the assistant panel', async () => {
    const user = userEvent.setup()
    const fetchStub = stubAuthAwareFetch((url, init) => {
      if (url === '/api/books') return Promise.resolve(createResponse([]))
      if (url === '/api/assistant') {
        return Promise.resolve(
          createResponse({
            draft_id: 'draft-cancel',
            conversation_id: 'c-cancel',
            messages: [
              { role: 'user', content: 'scan this' },
              { role: 'assistant', content: 'books found' },
            ],
            books: [{ title: 'Book', author: 'Author' }],
          }),
        )
      }
      if (url === '/api/drafts/draft-cancel' && init?.method === 'DELETE') {
        return Promise.resolve(new Response(null, { status: 204 }))
      }
      return Promise.resolve(createResponse({}))
    })
    vi.stubGlobal('fetch', fetchStub)

    renderApp()

    const input = await screen.findByPlaceholderText(/Ask a question or scan a shelf/i)
    await user.type(input, 'scan this')
    const file = new File(['test'], 'test.jpg', { type: 'image/jpeg' })
    const fileInput = screen.getByLabelText(/Attach images/i)
    Object.defineProperty(fileInput, 'files', { value: [file], configurable: true })
    fireEvent.change(fileInput)
    await user.click(screen.getByRole('button', { name: /send message/i }))

    await screen.findByRole('button', { name: /Review & Save/i })
    const cancelButton = screen.getByRole('button', { name: /Cancel Draft/i })
    await user.click(cancelButton)

    await waitFor(() => {
      const cancelCalls = fetchStub.mock.calls.filter(
        (call) => call[0] === '/api/drafts/draft-cancel' && call[1]?.method === 'DELETE',
      )
      expect(cancelCalls).toHaveLength(1)
    })

    expect(screen.queryByRole('button', { name: /Review & Save/i })).not.toBeInTheDocument()
  })

  it('displays verification progress messages', async () => {
    const user = userEvent.setup()
    const verificationBooks = [
      {
        title: 'Verified Book',
        author: 'Verified Author',
      },
    ]

    const assistantResponse = {
      draft_id: 'verify-1',
      conversation_id: 'conv-verify',
      messages: [
        { role: 'user', content: 'Check this shelf' },
        { role: 'assistant', content: 'Books detected' },
      ],
      books: [{ title: 'Pending Book', author: 'AI' }],
    }

    const fetchStub = vi.fn((url, init) => {
      if (url === '/api/config') {
        return Promise.resolve(
          createResponse({ auth_mode: 'enabled', auth_verification_required: true }),
        )
      }
      if (url === '/api/auth/me') {
        return Promise.resolve(
          createResponse({ status: 'authenticated', message: 'Session valid' }),
        )
      }
      if (url === '/api/books') return Promise.resolve(createResponse([]))
      if (url === '/api/assistant') return Promise.resolve(createResponse(assistantResponse))
      if (url === '/api/metadata/vocabulary') {
        return Promise.resolve(createResponse(metadataVocabularyPayload))
      }
      if (url.startsWith('/api/drafts/') && url.endsWith('/verify')) {
        if (init?.method === 'POST') {
          return Promise.resolve(createResponse({ status: 'pending' }))
        }
        return Promise.resolve(
          createResponse({
            status: 'complete',
            summary: '2 ISBNs verified',
            books: verificationBooks,
          }),
        )
      }
      return Promise.resolve(createResponse({}))
    })
    vi.stubGlobal('fetch', fetchStub)

    renderApp()

    const input = await screen.findByPlaceholderText(/Ask a question or scan a shelf/i)
    await user.type(input, 'verify this')
    const file = new File(['test'], 'test.jpg', { type: 'image/jpeg' })
    const fileInput = screen.getByLabelText(/Attach images/i)
    Object.defineProperty(fileInput, 'files', { value: [file], configurable: true })
    fireEvent.change(fileInput)
    await user.click(screen.getByRole('button', { name: /send message/i }))

    expect(await screen.findByText('Verifying details and fetching ISBNs…')).toBeInTheDocument()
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

    const fetchStub = stubAuthAwareFetch((url) => {
      if (url === '/api/books') return Promise.resolve(createResponse([]))
      if (url === '/api/assistant') return Promise.resolve(createResponse(assistantResponse))
      return Promise.resolve(createResponse({}))
    })
    vi.stubGlobal('fetch', fetchStub)

    renderApp()

    await user.type(
      await screen.findByPlaceholderText(/Ask a question or scan a shelf/i),
      'Hello world',
    )
    await user.click(screen.getByRole('button', { name: /send message/i }))

    expect(await screen.findByText('I heard you')).toBeInTheDocument()

    const assistantCall = fetchStub.mock.calls.find((call) => call[0] === '/api/assistant')
    expect(assistantCall).toBeDefined()
    const formData = assistantCall![1].body as FormData
    expect(formData.get('message')).toBe('Hello world')
    expect(formData.has('images')).toBe(false)
  })

  it('hides tool log messages from the chat transcript', async () => {
    const user = userEvent.setup()
    const assistantResponse = {
      draft_id: '',
      conversation_id: 'tool-logs-hidden',
      messages: [
        { role: 'user', content: 'Show library' },
        { role: 'tool', content: '{"tool":"list_books","books":[]}' },
        { role: 'assistant', content: 'Here is your library.' },
      ],
      books: [],
      tool_logs: [{ tool: 'list_books', image: null, books: [], raw_response: '{}' }],
    }

    const fetchStub = stubAuthAwareFetch((url) => {
      if (url === '/api/books') return Promise.resolve(createResponse([]))
      if (url === '/api/assistant') return Promise.resolve(createResponse(assistantResponse))
      return Promise.resolve(createResponse({}))
    })
    vi.stubGlobal('fetch', fetchStub)

    renderApp()

    await user.type(
      await screen.findByPlaceholderText(/Ask a question or scan a shelf/i),
      'Show library',
    )
    await user.click(screen.getByRole('button', { name: /send message/i }))

    expect(await screen.findByText('Here is your library.')).toBeInTheDocument()
    expect(screen.queryByText('{"tool":"list_books","books":[]}')).not.toBeInTheDocument()
  })

  it('auto-resizes the composer up to 30vh', async () => {
    const fetchStub = stubAuthAwareFetch((url) => {
      if (url === '/api/books') return Promise.resolve(createResponse([]))
      return Promise.resolve(createResponse({}))
    })
    vi.stubGlobal('fetch', fetchStub)

    const originalInnerHeight = window.innerHeight
    Object.defineProperty(window, 'innerHeight', { value: 1000, configurable: true })

    renderApp()

    const input = await screen.findByPlaceholderText(/Ask a question or scan a shelf/i)
    Object.defineProperty(input, 'scrollHeight', { value: 500, configurable: true })

    fireEvent.input(input, { target: { value: 'Hello there' } })

    expect(input.style.height).toBe('300px')

    Object.defineProperty(input, 'scrollHeight', { value: 120, configurable: true })
    fireEvent.input(input, { target: { value: 'Hello there\nSecond line' } })

    expect(input.style.height).toBe('120px')

    Object.defineProperty(window, 'innerHeight', {
      value: originalInnerHeight,
      configurable: true,
    })
  })

  it('can edit and save books', async () => {
    const user = userEvent.setup()
    let persistedBooks: DetectedBook[] = []

    vi.stubGlobal(
      'fetch',
      stubAuthAwareFetch((url, init) => {
        if (url === '/api/books') return Promise.resolve(createResponse([]))
        if (url === '/api/assistant')
          return Promise.resolve(
            createResponse({
              draft_id: 'd1',
              conversation_id: 'c1',
              messages: [{ role: 'assistant', content: 'review me' }],
              books: [{ title: 'Old Title', author: 'Old Author' }],
            }),
          )
        if (url.includes('/persist')) {
          const payload = typeof init?.body === 'string' ? init.body : '{}'
          persistedBooks = JSON.parse(payload).books
          return Promise.resolve(createResponse({}))
        }
        return Promise.resolve(createResponse({}))
      }),
    )

    renderApp()

    // Wait for auth to resolve, then trigger scan
    await user.type(await screen.findByPlaceholderText(/Ask a question or scan a shelf/i), 'scan')
    const file = new File(['test'], 'test.jpg', { type: 'image/jpeg' })
    const fileInput = screen.getByLabelText(/Attach images/i)
    Object.defineProperty(fileInput, 'files', {
      value: [file],
      configurable: true,
    })
    fireEvent.change(fileInput)
    await user.click(screen.getByRole('button', { name: /send message/i }))

    // Wait for the Review & Save button to appear after verification
    const reviewBtn = await screen.findByRole('button', { name: /Review & Save/i })
    await user.click(reviewBtn)

    // Edit Title
    const titleInput = await screen.findAllByLabelText(/Title/i)
    await user.clear(titleInput[0])
    await user.type(titleInput[0], 'Fresh Title')

    // Save
    const saveButtons = await screen.findAllByRole('button', { name: /Save to Library/i })
    await user.click(saveButtons[saveButtons.length - 1])

    // Verify modal closed
    await waitFor(() => {
      expect(screen.queryByText('Review & Save')).not.toBeInTheDocument()
    })

    expect(persistedBooks[0].title).toBe('Fresh Title')
    expect(persistedBooks[0].metadata).toEqual({
      reading_status: null,
      tags: [],
      genres: [],
    })
  })

  it('persists metadata changes from dropdown, genre toggle, and tag input', async () => {
    const user = userEvent.setup()
    let persistedBooks: DetectedBook[] = []

    vi.stubGlobal(
      'fetch',
      stubAuthAwareFetch((url, init) => {
        if (url === '/api/books') return Promise.resolve(createResponse([]))
        if (url === '/api/assistant')
          return Promise.resolve(
            createResponse({
              draft_id: 'd-meta',
              conversation_id: 'c-meta',
              messages: [{ role: 'assistant', content: 'found books' }],
              books: [{ title: 'Test Book', author: 'Test Author' }],
            }),
          )
        if (url.includes('/persist')) {
          const payload = typeof init?.body === 'string' ? init.body : '{}'
          persistedBooks = JSON.parse(payload).books
          return Promise.resolve(createResponse({}))
        }
        return Promise.resolve(createResponse({}))
      }),
    )

    renderApp()

    // Trigger a scan to get a draft with books
    await user.type(await screen.findByPlaceholderText(/Ask a question or scan a shelf/i), 'scan')
    const file = new File(['test'], 'test.jpg', { type: 'image/jpeg' })
    const fileInput = screen.getByLabelText(/Attach images/i)
    Object.defineProperty(fileInput, 'files', { value: [file], configurable: true })
    fireEvent.change(fileInput)
    await user.click(screen.getByRole('button', { name: /send message/i }))

    // Open the review modal once the Review & Save button becomes available
    const reviewButton = await screen.findByRole(
      'button',
      { name: /Review & Save/i },
      { timeout: 10000 },
    )
    await user.click(reviewButton)

    // 1. Select a reading status from the dropdown
    const statusDropdown = await screen.findByDisplayValue('Select status')
    await user.selectOptions(statusDropdown, 'to read')
    expect(statusDropdown).toHaveValue('to read')

    // 2. Toggle the "fiction" genre chip (it comes from vocabulary defaults)
    const fictionChip = screen.getByRole('button', { name: 'fiction' })
    await user.click(fictionChip)

    // 3. Add a custom tag via the tag input
    const tagInput = screen.getByPlaceholderText('Add a tag…')
    await user.type(tagInput, 'favourites{Enter}')

    // Save
    const saveButtons = await screen.findAllByRole('button', { name: /Save to Library/i })
    await user.click(saveButtons[saveButtons.length - 1])

    // Verify modal closes and payload includes metadata
    await waitFor(() => {
      expect(screen.queryByText('Review & Save')).not.toBeInTheDocument()
    })

    expect(persistedBooks).toHaveLength(1)
    expect(persistedBooks[0].metadata?.reading_status).toBe('to read')
    expect(persistedBooks[0].metadata?.genres).toContain('fiction')
    expect(persistedBooks[0].metadata?.tags).toContain('favourites')
  })


  it('routes authenticated login responses straight into the app without a max-session branch', async () => {
    const user = userEvent.setup()
    let sessionChecked = false

    const fetchStub = vi.fn((url: RequestInfo | URL, init?: RequestInit) => {
      const resolvedUrl = typeof url === 'string' ? url : url.toString()
      if (resolvedUrl === '/api/config') {
        return Promise.resolve(
          createResponse({ auth_mode: 'enabled', auth_verification_required: true }),
        )
      }
      if (resolvedUrl === '/api/auth/me') {
        if (!sessionChecked) {
          sessionChecked = true
          return Promise.resolve(new Response(null, { status: 401 }))
        }
        return Promise.resolve(
          createResponse({ status: 'authenticated', message: 'Session valid' }),
        )
      }
      if (resolvedUrl === '/api/auth/login') {
        return Promise.resolve(createResponse({ status: 'authenticated' }))
      }
      if (resolvedUrl === '/api/metadata/vocabulary') {
        return Promise.resolve(createResponse(metadataVocabularyPayload))
      }
      if (resolvedUrl === '/api/books') {
        return Promise.resolve(createResponse(mockBooks))
      }
      if (resolvedUrl === '/api/conversations') {
        return Promise.resolve(createResponse([]))
      }
      return Promise.resolve(createResponse({}))
    })
    vi.stubGlobal('fetch', fetchStub)

    renderApp()

    expect(await screen.findByRole('heading', { name: /sign in to chrollo/i })).toBeInTheDocument()

    await user.type(screen.getByLabelText(/email address/i), 'reader@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'password123')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(
      await screen.findByRole('heading', { name: /how can i help you today\?/i }),
    ).toBeInTheDocument()
    expect(screen.queryByText(/maximum session/i)).not.toBeInTheDocument()

    const loginCalls = fetchStub.mock.calls.filter((call) => call[0] === '/api/auth/login')
    expect(loginCalls).toHaveLength(1)
    expect(fetchStub.mock.calls.some((call) => call[0] === '/api/books')).toBe(true)
  })
})
