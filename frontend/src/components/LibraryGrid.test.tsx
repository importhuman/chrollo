import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import LibraryGrid from './LibraryGrid'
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
    isbn: '123',
    notes: 'First book note',
    metadata: { reading_status: 'reading', tags: ['tag1'], genres: ['fiction'] },
  },
  {
    id: 2,
    title: 'Book Two',
    author: 'Author Two',
    notes: 'Second book note',
    metadata: { reading_status: null, tags: [], genres: [] },
  },
]

const renderGrid = (props: Partial<Parameters<typeof LibraryGrid>[0]> = {}) => {
  return render(
    <LibraryGrid
      books={mockBooks}
      status="loaded"
      error={null}
      layout="grid"
      onLayoutChange={() => {}}
      metadataVocabulary={null}
      {...props}
    />,
  )
}

describe('LibraryGrid', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('fetch', vi.fn())
  })

  describe('edit mode', () => {
    it('renders checkboxes when editing', () => {
      renderGrid({ isEditing: true, selectedBookIds: new Set(), onSelectionChange: vi.fn() })

      const checkboxes = screen.getAllByRole('checkbox')
      expect(checkboxes.length).toBe(2)
    })

    it('does not render checkboxes when not editing', () => {
      renderGrid({ isEditing: false })

      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    })

    it('calls onSelectionChange when checkbox is clicked', async () => {
      const mockSelectionChange = vi.fn()
      renderGrid({
        isEditing: true,
        selectedBookIds: new Set(),
        onSelectionChange: mockSelectionChange,
      })

      const firstCheckbox = screen.getAllByRole('checkbox')[0]
      await fireEvent.click(firstCheckbox)

      expect(mockSelectionChange).toHaveBeenCalledWith(new Set([1]))
    })

    it('does not toggle selection when editing inputs are clicked', async () => {
      const user = userEvent.setup()
      const mockSelectionChange = vi.fn()
      renderGrid({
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
      renderGrid({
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

    it('shows delete button for each book when editing', () => {
      renderGrid({ isEditing: true, selectedBookIds: new Set(), onSelectionChange: vi.fn() })

      const deleteButtons = screen.getAllByRole('button', { name: /delete/i })
      expect(deleteButtons.length).toBe(2)
    })

    it('does not show delete buttons when not editing', () => {
      renderGrid({ isEditing: false })

      expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument()
    })

    it('highlights selected books', () => {
      renderGrid({
        isEditing: true,
        selectedBookIds: new Set([1]),
        onSelectionChange: vi.fn(),
      })

      // First book should be highlighted (selected)
      const firstTitleInput = screen.getAllByLabelText(/title/i)[0]
      const firstBook = firstTitleInput.closest('article')
      expect(firstBook).toHaveStyle({ borderColor: expect.any(String) })
    })

    it('renders inline title and author inputs when editing', async () => {
      renderGrid({ isEditing: true })

      expect(await screen.findAllByLabelText(/title/i)).toHaveLength(2)
      expect(screen.getAllByLabelText(/author/i)).toHaveLength(2)
    })

    it('shows notes content when not editing', () => {
      renderGrid({ isEditing: false })

      expect(screen.getByText('First book note')).toBeInTheDocument()
    })

    it('shows notes textarea in edit mode without toggle', async () => {
      renderGrid({ isEditing: true })

      expect(await screen.findAllByLabelText(/notes/i)).toHaveLength(2)
    })

    it('saves inline title edits on blur', async () => {
      const user = userEvent.setup()
      const { updateBook } = await import('../api')

      renderGrid({ isEditing: true, onReloadBooks: vi.fn() })

      const titleInput = (await screen.findAllByLabelText(/title/i))[0]
      await user.clear(titleInput)
      await user.type(titleInput, 'Updated Title')
      fireEvent.blur(titleInput)

      await waitFor(() => {
        expect(updateBook).toHaveBeenCalledWith(
          1,
          expect.objectContaining({ title: 'Updated Title' }),
        )
      })
    })
  })

  describe('layout', () => {
    it('renders grid layout by default', () => {
      renderGrid()

      expect(screen.getByText('Library')).toBeInTheDocument()
    })

    it('calls onLayoutChange when layout toggle is clicked', () => {
      const mockLayoutChange = vi.fn()
      renderGrid({ onLayoutChange: mockLayoutChange })

      const listButton = screen.getByRole('button', { name: /list view/i })
      fireEvent.click(listButton)

      expect(mockLayoutChange).toHaveBeenCalledWith('list')
    })
  })

  it('renders tag and genre chips with distinct styling', () => {
    renderGrid({ isEditing: false })

    const genreChip = screen.getByText('fiction')
    const tagChip = screen.getByText('tag1')

    expect(genreChip).toHaveAttribute('data-chip-kind', 'genre')
    expect(tagChip).toHaveAttribute('data-chip-kind', 'tag')
    expect(genreChip.getAttribute('style')).toContain('border-color: var(--accent)')
    expect(tagChip.getAttribute('style')).toContain('border-color: var(--border-strong)')
  })

  describe('empty state', () => {
    it('shows empty message when no books', () => {
      renderGrid({ books: [], status: 'loaded' })

      expect(screen.getByText(/your library is empty/i)).toBeInTheDocument()
    })

    it('shows loading state', () => {
      renderGrid({ status: 'loading' })

      expect(document.querySelector('.animate-pulse')).toBeInTheDocument()
    })

    it('shows error state', () => {
      renderGrid({ status: 'error', error: 'Failed to load' })

      expect(screen.getByText(/failed to load/i)).toBeInTheDocument()
    })
  })
})
