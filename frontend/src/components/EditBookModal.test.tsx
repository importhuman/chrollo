import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import EditBookModal from './EditBookModal'

const mockOnSave = vi.fn()
const mockOnClose = vi.fn()

const renderModal = (isOpen = true) => {
  return render(<EditBookModal isOpen={isOpen} onSave={mockOnSave} onClose={mockOnClose} />)
}

describe('EditBookModal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders form fields when open', () => {
    renderModal()

    expect(screen.getByLabelText('Title *')).toBeInTheDocument()
    expect(screen.getByLabelText('Author')).toBeInTheDocument()
    expect(screen.getByLabelText('ISBN')).toBeInTheDocument()
    expect(screen.getByLabelText('Reading Status')).toBeInTheDocument()
    expect(screen.getByLabelText('Tags (comma separated)')).toBeInTheDocument()
    expect(screen.getByLabelText('Genres (comma separated)')).toBeInTheDocument()
    expect(screen.getByLabelText('Notes')).toBeInTheDocument()
  })

  it('does not render when closed', () => {
    renderModal(false)

    expect(screen.queryByLabelText('Title *')).not.toBeInTheDocument()
  })

  it('shows validation error when title is empty', async () => {
    renderModal()

    const titleInput = screen.getByLabelText('Title *')
    await fireEvent.change(titleInput, { target: { value: '' } })

    const saveButton = screen.getByRole('button', { name: /add book/i })
    await fireEvent.click(saveButton)

    expect(await screen.findByText('Title is required')).toBeInTheDocument()
    expect(mockOnSave).not.toHaveBeenCalled()
  })

  it('calls onSave with form data when submitted', async () => {
    mockOnSave.mockResolvedValue(undefined)
    renderModal()

    await userEvent.type(screen.getByLabelText('Title *'), 'New Book')
    await userEvent.type(screen.getByLabelText('Author'), 'John Doe')
    await userEvent.type(screen.getByLabelText('ISBN'), '978-0-123456-78-9')
    await userEvent.selectOptions(screen.getByLabelText('Reading Status'), 'reading')
    await userEvent.type(screen.getByLabelText('Tags (comma separated)'), 'favorite, sci-fi')
    await userEvent.type(screen.getByLabelText('Genres (comma separated)'), 'fiction, adventure')
    await userEvent.type(screen.getByLabelText('Notes'), 'Great read!')

    await fireEvent.click(screen.getByRole('button', { name: /add book/i }))

    await waitFor(() => {
      expect(mockOnSave).toHaveBeenCalledWith({
        title: 'New Book',
        author: 'John Doe',
        isbn: '978-0-123456-78-9',
        notes: 'Great read!',
        metadata: {
          reading_status: 'reading',
          tags: ['favorite', 'sci-fi'],
          genres: ['fiction', 'adventure'],
        },
      })
    })
  })

  it('calls onClose when cancel is clicked', async () => {
    renderModal()

    await fireEvent.click(screen.getByRole('button', { name: /cancel/i }))

    expect(mockOnClose).toHaveBeenCalled()
  })

  it('clears form after successful save', async () => {
    mockOnSave.mockResolvedValue(undefined)
    renderModal()

    await userEvent.type(screen.getByLabelText('Title *'), 'New Book')
    await fireEvent.click(screen.getByRole('button', { name: /add book/i }))

    await waitFor(() => {
      expect(screen.getByLabelText('Title *')).toHaveValue('')
    })
  })
})
