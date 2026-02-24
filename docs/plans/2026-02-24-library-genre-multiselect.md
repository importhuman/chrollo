# Library Genre Multi-Select Dropdown Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the genre chip button list in library edit mode with a searchable multi-select dropdown that shows inline chips for selected genres.

**Architecture:** Keep `metadata.genres` as the single source of truth and update it through `onMetadataChange`. Replace the current genre button list in `LibraryMetadataEditor` with a custom dropdown that filters `genreOptions`, toggles selections, and renders selected genres as inline chips beneath the control. Preserve the existing add-genre input flow.

**Tech Stack:** React, TypeScript, Tailwind CSS, Vitest + Testing Library.

---

### Task 1: Add a failing test for searchable multi-select genres

**Files:**
- Modify: `frontend/src/components/LibraryMetadataEditor.test.tsx`

**Step 1: Write the failing test**

```typescript
test('filters genres in dropdown and toggles multi-select chips', async () => {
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

  await user.click(screen.getByRole('button', { name: /genres/i }))
  await user.type(screen.getByRole('textbox', { name: /search genres/i }), 'his')
  expect(screen.getByRole('checkbox', { name: 'History' })).toBeInTheDocument()
  expect(screen.queryByRole('checkbox', { name: 'Mystery' })).toBeNull()

  await user.click(screen.getByRole('checkbox', { name: 'History' }))
  expect(onMetadataChange).toHaveBeenLastCalledWith({
    genres: ['Fantasy', 'History'],
  })
})
```

**Step 2: Run test to verify it fails**

Run: `bun --cwd frontend run test LibraryMetadataEditor.test.tsx -t "filters genres in dropdown"`

Expected: FAIL because the dropdown/search UI does not exist yet.

---

### Task 2: Implement the dropdown UI and search filter

**Files:**
- Modify: `frontend/src/components/LibraryMetadataEditor.tsx`

**Step 1: Write minimal implementation**

```typescript
const [isGenreOpen, setIsGenreOpen] = useState(false)
const [genreSearch, setGenreSearch] = useState('')

const filteredGenreOptions = useMemo(() => {
  const query = genreSearch.trim().toLowerCase()
  if (!query) return genreOptions
  return genreOptions.filter((genre) => genre.toLowerCase().includes(query))
}, [genreOptions, genreSearch])
```

Render a button-like trigger labeled "Genres" (button role), a dropdown panel with a search input (aria-label "Search genres"), checkbox list for `filteredGenreOptions`, and inline chips for selected genres beneath the trigger. Keep the existing add-genre input row below the dropdown.

**Step 2: Run test to verify it passes**

Run: `bun --cwd frontend run test LibraryMetadataEditor.test.tsx -t "filters genres in dropdown"`

Expected: PASS.

---

### Task 3: Add tests for chip removal and empty search results

**Files:**
- Modify: `frontend/src/components/LibraryMetadataEditor.test.tsx`

**Step 1: Write failing tests**

```typescript
test('removes a selected genre chip', async () => {
  const user = userEvent.setup()
  const metadata = { reading_status: null, genres: ['Mystery'], tags: [] }
  const metadataVocabulary = {
    reading_statuses: { defaults: ['Unread'], custom: [] },
    genres: { defaults: ['Mystery'], custom: [] },
  }
  const onMetadataChange = vi.fn()

  render(
    <LibraryMetadataEditor
      metadata={metadata}
      metadataVocabulary={metadataVocabulary}
      onMetadataChange={onMetadataChange}
    />,
  )

  await user.click(screen.getByRole('button', { name: /genres/i }))
  await user.click(screen.getByRole('button', { name: /remove genre mystery/i }))

  expect(onMetadataChange).toHaveBeenLastCalledWith({ genres: [] })
})

test('shows no matches when search filters out all genres', async () => {
  const user = userEvent.setup()
  const metadata = { reading_status: null, genres: [], tags: [] }
  const metadataVocabulary = {
    reading_statuses: { defaults: ['Unread'], custom: [] },
    genres: { defaults: ['Fantasy'], custom: [] },
  }
  const onMetadataChange = vi.fn()

  render(
    <LibraryMetadataEditor
      metadata={metadata}
      metadataVocabulary={metadataVocabulary}
      onMetadataChange={onMetadataChange}
    />,
  )

  await user.click(screen.getByRole('button', { name: /genres/i }))
  await user.type(screen.getByRole('textbox', { name: /search genres/i }), 'zz')
  expect(screen.getByText(/no matches/i)).toBeInTheDocument()
})
```

**Step 2: Run tests to verify they fail**

Run: `bun --cwd frontend run test LibraryMetadataEditor.test.tsx -t "removes a selected genre chip"`

Expected: FAIL because the remove affordance and "no matches" message are not wired yet.

---

### Task 4: Implement chip removal affordance and empty-state copy

**Files:**
- Modify: `frontend/src/components/LibraryMetadataEditor.tsx`

**Step 1: Write minimal implementation**

Add a remove button on each selected chip with an accessible name like `"Remove genre <genre>"` and show an inline empty-state message when `filteredGenreOptions` is empty.

**Step 2: Run tests to verify they pass**

Run: `bun --cwd frontend run test LibraryMetadataEditor.test.tsx -t "removes a selected genre chip"`

Expected: PASS.

---

### Task 5: Verify dropdown close behavior (optional)

**Files:**
- Modify: `frontend/src/components/LibraryMetadataEditor.test.tsx`
- Modify: `frontend/src/components/LibraryMetadataEditor.tsx`

**Step 1: Write failing test**

```typescript
test('closes the genre dropdown when pressing escape', async () => {
  const user = userEvent.setup()
  const metadata = { reading_status: null, genres: [], tags: [] }
  const metadataVocabulary = {
    reading_statuses: { defaults: ['Unread'], custom: [] },
    genres: { defaults: ['Fantasy'], custom: [] },
  }
  const onMetadataChange = vi.fn()

  render(
    <LibraryMetadataEditor
      metadata={metadata}
      metadataVocabulary={metadataVocabulary}
      onMetadataChange={onMetadataChange}
    />,
  )

  await user.click(screen.getByRole('button', { name: /genres/i }))
  expect(screen.getByRole('textbox', { name: /search genres/i })).toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('textbox', { name: /search genres/i })).toBeNull()
})
```

**Step 2: Run test to verify it fails**

Run: `bun --cwd frontend run test LibraryMetadataEditor.test.tsx -t "closes the genre dropdown"`

Expected: FAIL if escape handling is missing.

**Step 3: Implement minimal close behavior**

Add a `keydown` handler to close on `Escape` while open.

**Step 4: Run test to verify it passes**

Run: `bun --cwd frontend run test LibraryMetadataEditor.test.tsx -t "closes the genre dropdown"`

Expected: PASS.

---

### Task 6: Run targeted and full checks

**Step 1: Run component test suite**

Run: `bun --cwd frontend run test LibraryMetadataEditor.test.tsx`

Expected: PASS.

**Step 2: Run full verification**

Run: `make check`

Expected: PASS for lint/format/test as required.

---

### Task 7: Commit changes

**Step 1: Review status**

Run: `git status -sb`

**Step 2: Add only relevant files**

Run: `git add frontend/src/components/LibraryMetadataEditor.tsx frontend/src/components/LibraryMetadataEditor.test.tsx docs/plans/2026-02-24-library-genre-multiselect.md`

**Step 3: Commit**

Run: `git commit -m "feat: add searchable genre dropdown in editor"`

---
