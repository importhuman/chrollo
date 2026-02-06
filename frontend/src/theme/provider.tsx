import { useCallback, useState } from 'react'
import type { ReactNode } from 'react'
import { ThemeContext } from './context'

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [currentTheme, setCurrentTheme] = useState<'light' | 'dark'>('light')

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
