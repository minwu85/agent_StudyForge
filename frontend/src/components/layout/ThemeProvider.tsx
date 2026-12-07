import type { ReactNode } from 'react'
import { ThemeContext, useThemeState } from '../../hooks/useTheme'

/** Gives the whole app one theme state, so the top-bar toggle and the Settings page always agree. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  return <ThemeContext.Provider value={useThemeState()}>{children}</ThemeContext.Provider>
}
