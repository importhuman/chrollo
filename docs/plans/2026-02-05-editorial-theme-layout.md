# Editorial Sidebar + Theme Layout Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Match the `docs/design/editorial_sidebar_expanded.png` mockup by turning the chat/library experience into an editorial-quality split layout and make all tonal choices driven by a theme toggle so we can swap looks quickly.

**Architecture:** Build a theme engine around CSS custom properties, a provider, and a switcher button, then refactor `App`/child components into a hero + sidebar grid that mirrors the mockup while importing those variables for colors, spacing, and motion.

**Tech Stack:** React + Vite + Tailwind (frontend), Vitest + Testing Library for unit tests, CSS variables for theming.

---

### Task 1: Theme engine + toggle button

**Files:**
- Create: `frontend/src/theme.ts`
- Modify: `frontend/src/App.tsx`, `frontend/src/App.css`, `frontend/src/components/Sidebar.tsx`, `frontend/src/components/LibraryList.tsx`, `frontend/src/components/UnifiedChat.tsx`, `frontend/src/main.tsx`
- Test: `frontend/src/theme.test.ts`

**Step 1: Write the failing test**

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeProvider, useTheme } from './theme'

function TestButton() {
  const { currentTheme, toggleTheme } = useTheme()
  return (
    <button onClick={toggleTheme}>
      Active: {currentTheme}
    </button>
  )
}

test('theme toggler flips between editorial palettes', async () => {
  render(
    <ThemeProvider>
      <TestButton />
    </ThemeProvider>
  )
  expect(screen.getByRole('button')).toHaveTextContent('Active: light')
  await userEvent.click(screen.getByRole('button'))
  expect(screen.getByRole('button')).toHaveTextContent('Active: dark')
})
```

**Step 2: Run test to verify it fails**

Run: `npm --prefix frontend run test theme` (limit to the new suite once it exists)
Expected: FAIL because neither `ThemeProvider` nor `useTheme` exist yet.

**Step 3: Write minimal implementation**

```tsx
type Theme = 'light' | 'dark'
const ThemeContext = createContext({ currentTheme: 'light' as Theme, toggleTheme: () => {} })

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [currentTheme, setCurrentTheme] = useState<Theme>('light')
  const toggleTheme = () => setCurrentTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
  return (
    <ThemeContext.Provider value={{ currentTheme, toggleTheme }}>
      <div data-theme={currentTheme}>{children}</div>
    </ThemeContext.Provider>
  )
}

export const useTheme = () => useContext(ThemeContext)
```

Also wire `main.tsx` to wrap `<App />` in `ThemeProvider`, import CSS variables from `App.css`, and decorate the toggle button inside `App.tsx` (likely inside the hero header) so it calls `toggleTheme`.

**Step 4: Run test to verify it passes**

Run: `npm --prefix frontend run test theme`
Expected: PASS after `ThemeProvider` is defined and exposes `useTheme`.

**Step 5: Commit**

```bash
git add frontend/src/theme.ts frontend/src/App.tsx frontend/src/main.tsx frontend/src/App.css frontend/src/theme.test.ts
git commit -m "feat: add theme engine and toggler"
```

### Task 2: Editorial layout + responsive mood cards

**Files:**
- Modify: `frontend/src/App.tsx`, `frontend/src/components/Sidebar.tsx`, `frontend/src/components/UnifiedChat.tsx`, `frontend/src/components/LibraryList.tsx`, `frontend/src/App.css`
- Create: `frontend/src/components/EditorialPanel.tsx`, `frontend/src/components/ThemePanel.tsx`
- Update tests: `frontend/src/App.test.tsx`

**Step 1: Write the failing test**

```tsx
import { render, screen } from '@testing-library/react'
import App from './App'

test('renders editorial hero messaging that matches the mockup', () => {
  render(<App />)
  expect(screen.getByRole('heading', { name: /current bookshelf/i })).toBeInTheDocument()
  expect(screen.getByText(/agentic chat/i)).toBeInTheDocument()
})
```

**Step 2: Run test to verify it fails**

Run: `npm --prefix frontend run test App.test.tsx`
Expected: FAIL because the new hero structure and copy are not implemented yet.

**Step 3: Write minimal implementation**

1. Replace the main `App` layout with a three-column split: a decorative sidebar panel, the chat stack, and the library list, anchored by editorial typography and custom backgrounds defined via CSS variables in `App.css`.
2. Introduce `EditorialPanel` to render the hero copy, blurred gradient circles, and a CTA button, respecting the design. Add `ThemePanel` for theme descriptions + toggler (reuses data from Task 1). Update `Sidebar`, `UnifiedChat`, and `LibraryList` to include new structural wrappers that match mockup sections (cards, subtle gradient borders, etc.).
3. Apply CSS variables like `--color-background`, `--color-card`, `--color-accent`, and tie them to `[data-theme=light]` / `[data-theme=dark]` selectors in `App.css` so the visuals update when the toggle changes.

**Step 4: Run test to verify it passes**

Run: `npm --prefix frontend run test App.test.tsx`
Expected: PASS once the new headings/copy exist and the layout renders the hero text.

**Step 5: Commit**

```bash
git add frontend/src/App.tsx frontend/src/components/EditorialPanel.tsx frontend/src/components/ThemePanel.tsx frontend/src/components/Sidebar.tsx frontend/src/components/UnifiedChat.tsx frontend/src/components/LibraryList.tsx frontend/src/App.css frontend/src/App.test.tsx
git commit -m "feat: build editorial layout"
```
