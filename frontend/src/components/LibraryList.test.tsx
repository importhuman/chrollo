import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import LibraryList from './LibraryList'
import type { BookRow } from '../api'

vi.mock('../api', () => ({
  deleteBook: vi.fn(),
  updateBook: vi.fn().mockResolvedValue({}),
}))

const mockBooks: BookRow[] = [
  {
    id: 1,
    title: 'Book One',
    author: 'Author One',
    notes: 'First book note',
    metadata: { reading_status: null, tags: ['tag1'], genres: ['fiction'] },
  },
  {
    id: 2,
    title: 'Book Two',
    author: 'Author Two',
    notes: 'Second book note',
    metadata: { reading_status: null, tags: [], genres: [] },
  },
]

const renderList = (props: Partial<Parameters<typeof LibraryList>[0]> = {}) =>
  render(
    <LibraryList
      books={mockBooks}
      status="loaded"
      error={null}
      layout="list"
      onLayoutChange={() => {}}
      metadataVocabulary={null}
      {...props}
    />,
  )

describe('LibraryList', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('does not toggle selection when editing inputs are clicked', async () => {
    const user = userEvent.setup()
    const mockSelectionChange = vi.fn()
    renderList({
      isEditing: true,
      selectedBookIds: new Set(),
      onSelectionChange: mockSelectionChange,
    })

    const titleInput = (await screen.findAllByLabelText(/title/i))[0]
    await user.click(titleInput)

    expect(mockSelectionChange).not.toHaveBeenCalled()
  })

  it('removes selection when deleting a selected book', async () => {
    const user = userEvent.setup()
    const mockSelectionChange = vi.fn()
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderList({
      isEditing: true,
      selectedBookIds: new Set([1]),
      onSelectionChange: mockSelectionChange,
      onReloadBooks: vi.fn(),
    })

    const deleteButtons = screen.getAllByRole('button', { name: /delete/i })
    await user.click(deleteButtons[0])

    expect(mockSelectionChange).toHaveBeenCalledWith(new Set())
    confirmSpy.mockRestore()
  })

  it('shows notes content when not editing', () => {
    renderList({ isEditing: false })

    expect(screen.getByText('First book note')).toBeInTheDocument()
  })

  it('shows notes textarea in edit mode without toggle', async () => {
    renderList({ isEditing: true })

    expect(await screen.findAllByLabelText(/notes/i)).toHaveLength(2)
  })

  it('renders tag and genre chips with distinct styling', () => {
    renderList({ isEditing: false })

    const genreChip = screen.getByText('fiction')
    const tagChip = screen.getByText('tag1')

    expect(genreChip).toHaveAttribute('data-chip-kind', 'genre')
    expect(tagChip).toHaveAttribute('data-chip-kind', 'tag')
    expect(genreChip.getAttribute('style')).toContain('border-color: var(--accent)')
    expect(tagChip.getAttribute('style')).toContain('border-color: var(--border-strong)')
  })
})
