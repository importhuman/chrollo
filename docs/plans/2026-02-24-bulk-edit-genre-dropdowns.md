# Bulk Edit Genre Dropdowns Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the bulk edit Add/Remove genres text inputs with searchable multi-select dropdowns that mirror the library edit experience.

**Architecture:** Update `BulkEditModal` to store add/remove genres as arrays and render two dropdowns (Add genres / Remove genres) with search, checkbox lists, removable chips, and summary labels. Derive genre options from defaults + custom + selected entries so newly added genres appear immediately. Keep payload construction and conflict resolution logic but remove comma parsing.

**Tech Stack:** React, TypeScript, Tailwind CSS, Vitest + Testing Library.

---

### Task 1: Add failing tests for bulk edit genre dropdowns

**Files:**
- Modify: `frontend/src/App.test.tsx`

**Step 1: Write the failing test**

Update the existing bulk edit test to use the new dropdowns. Example expectations:

```typescript
await user.click(screen.getByRole('button', { name: /add genres selected/i }))
await user.click(screen.getByRole('checkbox', { name: 'fiction' }))
await user.click(screen.getByRole('button', { name: /remove genres selected/i }))
await user.click(screen.getByRole('checkbox', { name: 'classic' }))
```

Keep the payload expectations the same (`add_genres: ['fiction']`, `remove_genres: ['classic']`).

**Step 2: Run test to verify it fails**

Run: `bun --cwd frontend run test -- App.test.tsx -t "applies bulk metadata edits to selected books"`

Expected: FAIL because the dropdown UI does not exist yet.

---

### Task 2: Implement bulk edit genre dropdown UI

**Files:**
- Modify: `frontend/src/components/BulkEditModal.tsx`

**Step 1: Write minimal implementation**

Replace `addGenres`/`removeGenres` string states with `string[]` arrays. Add two dropdowns with:
- Summary label (`No genres selected` / `1 genre selected` / `X genres selected`)
- Caret icon
- Search input with `aria-label="Search genres"`
- Checkbox list filtered by search
- Removable chips under each dropdown
- Empty-state text `No matches found.`

Derive options with `mergeOptions(defaults+custom, [...addGenres, ...removeGenres])` so newly selected genres show up immediately. Update `buildOperations` to use arrays directly and preserve conflict resolution.

**Step 2: Run test to verify it passes**

Run: `bun --cwd frontend run test -- App.test.tsx -t "applies bulk metadata edits to selected books"`

Expected: PASS.

---

### Task 3: Add focused bulk edit dropdown test (optional)

**Files:**
- Modify: `frontend/src/App.test.tsx` (or create `frontend/src/components/BulkEditModal.test.tsx` if existing)

**Step 1: Write failing test**

Add a small test that verifies:
- Summary label updates from `No genres selected` to `1 genre selected`
- Newly selected genre appears as a checkbox option on reopen

**Step 2: Run test to verify it fails**

Run: `bun --cwd frontend run test -- App.test.tsx -t "bulk edit genre dropdown summary"`

Expected: FAIL until implementation is complete.

---

### Task 4: Run full checks

**Step 1: Run frontend test suite**

Run: `bun --cwd frontend run test -- App.test.tsx`

Expected: PASS.

**Step 2: Run full verification**

Run: `make check`

Expected: PASS.

---

### Task 5: Commit changes

**Step 1: Review status**

Run: `git status -sb`

**Step 2: Add only relevant files**

Run: `git add frontend/src/components/BulkEditModal.tsx frontend/src/App.test.tsx docs/plans/2026-02-24-bulk-edit-genre-dropdowns.md`

**Step 3: Commit**

Run: `git commit -m "feat: add bulk edit genre dropdowns"`

---
