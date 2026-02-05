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
