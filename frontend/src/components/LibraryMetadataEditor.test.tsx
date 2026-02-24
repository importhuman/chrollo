import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import LibraryMetadataEditor from './LibraryMetadataEditor'
import type { BookMetadata } from '../types'
import type { MetadataVocabularyResponse } from '../api'

const mockVocabulary: MetadataVocabularyResponse = {
  reading_statuses: { defaults: ['reading', 'to read'], custom: [] },
  genres: { defaults: ['fiction', 'fantasy'], custom: [] },
}

const baseMetadata: BookMetadata = {
  reading_status: null,
  tags: [],
  genres: [],
}

describe('LibraryMetadataEditor', () => {
  it('shows vocabulary-backed controls and emits status updates', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <LibraryMetadataEditor
        metadata={baseMetadata}
        metadataVocabulary={mockVocabulary}
        onMetadataChange={onChange}
      />,
    )

    await user.selectOptions(screen.getByRole('combobox'), 'reading')
    expect(onChange).toHaveBeenLastCalledWith({ reading_status: 'reading' })
  })

  it('toggles genres when checkboxes are clicked', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const { rerender } = render(
      <LibraryMetadataEditor
        metadata={baseMetadata}
        metadataVocabulary={mockVocabulary}
        onMetadataChange={onChange}
      />,
    )

    await user.click(screen.getByRole('button', { name: /genre(s)? selected/i }))
    await user.click(screen.getByRole('checkbox', { name: 'fiction' }))
    expect(onChange).toHaveBeenLastCalledWith({ genres: ['fiction'] })

    rerender(
      <LibraryMetadataEditor
        metadata={{ ...baseMetadata, genres: ['fiction'] }}
        metadataVocabulary={mockVocabulary}
        onMetadataChange={onChange}
      />,
    )
    await user.click(screen.getByRole('checkbox', { name: 'fiction' }))
    expect(onChange).toHaveBeenLastCalledWith({ genres: [] })
  })

  it('shows the selected-genre summary and caret', () => {
    const { rerender } = render(
      <LibraryMetadataEditor
        metadata={baseMetadata}
        metadataVocabulary={mockVocabulary}
        onMetadataChange={vi.fn()}
      />,
    )

    expect(screen.getByRole('button', { name: /no genres selected/i })).toBeInTheDocument()
    expect(screen.getByTestId('genre-dropdown-caret')).toBeInTheDocument()

    rerender(
      <LibraryMetadataEditor
        metadata={{ ...baseMetadata, genres: ['fiction', 'fantasy'] }}
        metadataVocabulary={mockVocabulary}
        onMetadataChange={vi.fn()}
      />,
    )

    expect(screen.getByRole('button', { name: /2 genres selected/i })).toBeInTheDocument()
  })

  it('filters genres in dropdown and updates the selection', async () => {
    const user = userEvent.setup()
    const metadata = { reading_status: null, genres: ['Fantasy'], tags: [] }
    const metadataVocabulary = {
      reading_statuses: { defaults: ['Unread'], custom: [] },
      genres: { defaults: ['Fantasy', 'History', 'Mystery'], custom: ['Space Opera'] },
    }
    const onMetadataChange = vi.fn()

    render(
      <LibraryMetadataEditor
        metadata={metadata}
        metadataVocabulary={metadataVocabulary}
        onMetadataChange={onMetadataChange}
      />,
    )

    await user.click(screen.getByRole('button', { name: /genre(s)? selected/i }))
    await user.type(screen.getByRole('textbox', { name: /search genres/i }), 'his')
    expect(screen.getByRole('checkbox', { name: 'History' })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Mystery' })).toBeNull()

    await user.click(screen.getByRole('checkbox', { name: 'History' }))
    expect(onMetadataChange).toHaveBeenLastCalledWith({
      genres: ['Fantasy', 'History'],
    })
  })

  it('removes a selected genre chip', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <LibraryMetadataEditor
        metadata={{ ...baseMetadata, genres: ['fiction'] }}
        metadataVocabulary={mockVocabulary}
        onMetadataChange={onChange}
      />,
    )

    await user.click(screen.getByRole('button', { name: /remove genre fiction/i }))
    expect(onChange).toHaveBeenLastCalledWith({ genres: [] })
  })

  it('includes newly added genres in the dropdown', async () => {
    const user = userEvent.setup()
    let currentMetadata = { ...baseMetadata }
    const onChange = vi.fn((updates: Partial<BookMetadata>) => {
      currentMetadata = { ...currentMetadata, ...updates }
    })
    const { rerender } = render(
      <LibraryMetadataEditor
        metadata={currentMetadata}
        metadataVocabulary={mockVocabulary}
        onMetadataChange={onChange}
      />,
    )

    const genreInput = screen.getByPlaceholderText('Add a new genre…')
    await user.type(genreInput, 'Historical fiction')
    const genreRow = genreInput.closest('div')
    const addButton = within(genreRow ?? document.body).getByRole('button', { name: /add/i })
    await user.click(addButton)

    expect(onChange).toHaveBeenLastCalledWith({ genres: ['Historical fiction'] })

    rerender(
      <LibraryMetadataEditor
        metadata={currentMetadata}
        metadataVocabulary={mockVocabulary}
        onMetadataChange={onChange}
      />,
    )

    await user.click(screen.getByRole('button', { name: /genre(s)? selected/i }))
    expect(screen.getByRole('checkbox', { name: 'Historical fiction' })).toBeInTheDocument()
  })

  it('shows no matches when search filters out all genres', async () => {
    const user = userEvent.setup()
    render(
      <LibraryMetadataEditor
        metadata={baseMetadata}
        metadataVocabulary={mockVocabulary}
        onMetadataChange={vi.fn()}
      />,
    )

    await user.click(screen.getByRole('button', { name: /genre(s)? selected/i }))
    await user.type(screen.getByRole('textbox', { name: /search genres/i }), 'zzz')
    expect(screen.getByText('No matches found.')).toBeInTheDocument()
  })

  it('closes the genre dropdown when pressing escape', async () => {
    const user = userEvent.setup()
    render(
      <LibraryMetadataEditor
        metadata={baseMetadata}
        metadataVocabulary={mockVocabulary}
        onMetadataChange={vi.fn()}
      />,
    )

    await user.click(screen.getByRole('button', { name: /genre(s)? selected/i }))
    expect(screen.getByRole('textbox', { name: /search genres/i })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('textbox', { name: /search genres/i })).toBeNull()
  })

  it('adds tags via the add input', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <LibraryMetadataEditor
        metadata={baseMetadata}
        metadataVocabulary={mockVocabulary}
        onMetadataChange={onChange}
      />,
    )

    const input = screen.getByPlaceholderText('Add a tag…') as HTMLInputElement
    await user.type(input, 'favorites')
    const addButtons = screen.getAllByRole('button', { name: /add/i })
    await user.click(addButtons[addButtons.length - 1])
    expect(onChange).toHaveBeenLastCalledWith({ tags: ['favorites'] })
  })

  it('removes tags when tag buttons are clicked', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <LibraryMetadataEditor
        metadata={{ ...baseMetadata, tags: ['favorites'] }}
        metadataVocabulary={mockVocabulary}
        onMetadataChange={onChange}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'favorites ×' }))
    expect(onChange).toHaveBeenLastCalledWith({ tags: [] })
  })

  it('keeps add controls wrapped within the card', () => {
    const onChange = vi.fn()
    render(
      <LibraryMetadataEditor
        metadata={baseMetadata}
        metadataVocabulary={mockVocabulary}
        onMetadataChange={onChange}
      />,
    )

    // The add-row wrapper should allow wrapping so the Add button never overflows.
    const genreInput = screen.getByPlaceholderText('Add a new genre…')
    const genreRow = genreInput.closest('div')
    expect(genreRow).not.toBeNull()
    expect(genreRow?.className).toContain('flex-wrap')

    // The input needs min-w-0 so it can shrink before overflowing the card.
    expect(genreInput.className).toContain('min-w-0')

    const tagInput = screen.getByPlaceholderText('Add a tag…')
    const tagRow = tagInput.closest('div')
    expect(tagRow).not.toBeNull()
    expect(tagRow?.className).toContain('flex-wrap')
    expect(tagInput.className).toContain('min-w-0')
  })
})
