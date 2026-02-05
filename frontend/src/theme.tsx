import { createContext, ReactNode, useCallback, useContext, useState } from 'react'

export type ThemeName = 'light' | 'dark'

type ThemeContextValue = {
  currentTheme: ThemeName
  toggleTheme: () => void
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [currentTheme, setCurrentTheme] = useState<ThemeName>('light')

  const toggleTheme = useCallback(() => {
    setCurrentTheme((previous) => (previous === 'light' ? 'dark' : 'light'))
  }, [])

  return (
    <ThemeContext.Provider value={{ currentTheme, toggleTheme }}>
      <div className="theme-shell" data-theme={currentTheme}>
        {children}
      </div>
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const context = useContext(ThemeContext)

  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider')
  }

  return context
}
