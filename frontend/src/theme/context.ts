import { createContext, useContext } from 'react'

export type ThemeName = 'light' | 'dark'

type ThemeContextValue = {
  currentTheme: ThemeName
  toggleTheme: () => void
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined)

export function useTheme() {
  const context = useContext(ThemeContext)

  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider')
  }

  return context
}

export { ThemeContext }
