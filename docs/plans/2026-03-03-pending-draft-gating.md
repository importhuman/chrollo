# Pending Draft Gating Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Only show the review CTA for real drafts (non-empty `draft_id`) and remove all hardcoded “Review or Save?” transcript messages after verification.

**Architecture:** Gate `pendingDraft` creation in the frontend on a non-empty `draft_id` and book results, and stop appending “Review or Save?” messages in both frontend verification polling and backend verification persistence. Keep assistant summary messages out of the transcript for this flow per product direction.

**Tech Stack:** React + Vite + TypeScript (Vitest), FastAPI (pytest), Bun/uv

---

### Task 1: Frontend pendingDraft gating + remove verification prompt text

**Files:**
- Modify: `frontend/src/App.test.tsx`
- Modify: `frontend/src/hooks/useAssistantSession.ts`

**Step 1: Write the failing tests**

Add two tests in `frontend/src/App.test.tsx`:

1) Gate pendingDraft on `draft_id`:

```typescript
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

  await user.type(await screen.findByPlaceholderText(/Ask a question or scan a shelf/i), 'list my books')
  await user.click(screen.getByRole('button', { name: /send message/i }))

  expect(await screen.findByText('list books result')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Review & Save/i })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Save to Library/i })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Cancel Draft/i })).not.toBeInTheDocument()
})
```

2) Remove “Review or Save?” transcript message on verification:

```typescript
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
```

**Step 2: Run tests to verify they fail**

Run: `bun --cwd frontend test src/App.test.tsx --run`

Expected: FAIL due to “Review or Save?” still appearing and pendingDraft still showing CTA without draft_id.

**Step 3: Write minimal implementation**

Update `frontend/src/hooks/useAssistantSession.ts`:

- Gate `setPendingDraft` on `payload.draft_id` being a non-empty string.
- Remove the `appendAssistantMessage(... 'Review or Save?')` call after verification completes.
- Add a detailed comment explaining why pendingDraft is gated by `draft_id`.

Example change (exact logic, not full file):

```typescript
const hasDraftId = typeof payload.draft_id === 'string' && payload.draft_id.trim() !== ''
if (hasDraftId && books.length > 0) {
  // Only set pendingDraft for real scan/enrichment flows that created a draft.
  // This prevents list_books or manual responses from showing the review CTA.
  setPendingDraft({
    draftId: payload.draft_id,
    books,
    originalBooks: books.map((book) => ({ ...book })),
    isVerified: false,
    conversationId: payload.conversation_id,
  })
} else {
  setPendingDraft(null)
}
```

And in verification completion:

```typescript
// Do not append a "Review or Save?" transcript message; CTA alone is the prompt.
verificationRef.current = null
return
```

**Step 4: Run tests to verify they pass**

Run: `bun --cwd frontend test src/App.test.tsx --run`

Expected: PASS.

**Step 5: Commit**

Skip commit here; final commit happens after backend updates to keep one commit for the P1 task.

---

### Task 2: Backend verification transcript cleanup

**Files:**
- Modify: `backend/tests/test_main.py`
- Modify: `backend/tests/test_enrichment.py`
- Modify: `backend/app/main.py`

**Step 1: Write the failing tests**

Update tests to assert only the summary message exists after verification, and no “Review or Save?” line is appended:

- `backend/tests/test_main.py`:

```python
refreshed = load_conversation(conversations_dir, state.conversation_id, 60)
assert refreshed.messages[-1]["content"] == "Verification complete — 1 ISBN change detected."
assert all("Review or Save?" not in message["content"] for message in refreshed.messages)
```

- `backend/tests/test_enrichment.py`:

```python
assert messages[-1]["content"] == "2 ISBN matches"
assert all("Review or Save?" not in message["content"] for message in messages)
```

**Step 2: Run tests to verify they fail**

Run: `uv run pytest backend/tests/test_main.py::test_execute_verification_appends_summary_message backend/tests/test_enrichment.py::test_enrich_books_records_summary -v`

Expected: FAIL because “Review or Save?” is still appended.

**Step 3: Write minimal implementation**

Update `backend/app/main.py` to stop appending the review prompt:

```python
if user_id is not None:
    summary_message = summary or "Verification complete."
    _append_conversation_message(
        user_id,
        conversation_id,
        {"role": "assistant", "content": summary_message},
    )
```

Remove the second `_append_conversation_message` that wrote “Review or Save?”.

**Step 4: Run tests to verify they pass**

Run: `uv run pytest backend/tests/test_main.py::test_execute_verification_appends_summary_message backend/tests/test_enrichment.py::test_enrich_books_records_summary -v`

Expected: PASS.

**Step 5: Commit**

One commit for the whole P1 task after frontend + backend changes:

```bash
git status -sb
git add frontend/src/App.test.tsx frontend/src/hooks/useAssistantSession.ts backend/app/main.py backend/tests/test_main.py backend/tests/test_enrichment.py
git commit -m "fix: gate pending drafts and remove review prompt"
```

---

### Task 3: Verification + UI check

**Files:**
- Modify: `PROGRESS.md`

**Step 1: UI verification**

Use agent-browser + Chrome DevTools MCP to verify:
- A scan with real draft_id shows CTA only (no “Review or Save?” message).
- A list_books/manual response does not show CTA.

**Step 2: Full verification**

Run: `make check`

Expected: PASS.

**Step 3: Update progress log**

Add entry to `PROGRESS.md` under today’s date (IST), most recent first.

**Step 4: Commit**

If `PROGRESS.md` is updated after the code commit, include it in the same commit above to keep one commit for the P1 task.
