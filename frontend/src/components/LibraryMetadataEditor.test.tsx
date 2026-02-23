import { render, screen, fireEvent } from '@testing-library/react'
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
  it('shows vocabulary-backed controls and emits status updates', () => {
    const onChange = vi.fn()
    render(
      <LibraryMetadataEditor
        metadata={baseMetadata}
        metadataVocabulary={mockVocabulary}
        onMetadataChange={onChange}
      />,
    )

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'reading' } })
    expect(onChange).toHaveBeenCalledWith({ reading_status: 'reading' })
  })

  it('toggles genres when buttons are clicked', () => {
    const onChange = vi.fn()
    const { rerender } = render(
      <LibraryMetadataEditor
        metadata={baseMetadata}
        metadataVocabulary={mockVocabulary}
        onMetadataChange={onChange}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'fiction' }))
    expect(onChange).toHaveBeenCalledWith({ genres: ['fiction'] })

    rerender(
      <LibraryMetadataEditor
        metadata={{ ...baseMetadata, genres: ['fiction'] }}
        metadataVocabulary={mockVocabulary}
        onMetadataChange={onChange}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'fiction' }))
    expect(onChange).toHaveBeenCalledWith({ genres: [] })
  })

  it('adds and removes tags via the add input', () => {
    const onChange = vi.fn()
    render(
      <LibraryMetadataEditor
        metadata={baseMetadata}
        metadataVocabulary={mockVocabulary}
        onMetadataChange={onChange}
      />,
    )

    const input = screen.getByPlaceholderText('Add a tag…') as HTMLInputElement
    fireEvent.change(input, { target: { value: 'favorites' } })
    const addButtons = screen.getAllByRole('button', { name: /add/i })
    fireEvent.click(addButtons[addButtons.length - 1])
    expect(onChange).toHaveBeenCalledWith({ tags: ['favorites'] })
  })

  it('removes tags when tag buttons are clicked', () => {
    const onChange = vi.fn()
    render(
      <LibraryMetadataEditor
        metadata={{ ...baseMetadata, tags: ['favorites'] }}
        metadataVocabulary={mockVocabulary}
        onMetadataChange={onChange}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'favorites ×' }))
    expect(onChange).toHaveBeenCalledWith({ tags: [] })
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
