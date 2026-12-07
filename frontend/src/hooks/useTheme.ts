import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import {
  applyTheme,
  resolveChoice,
  storedChoice,
  storeThemeChoice,
  systemTheme,
  watchSystemTheme,
  type Theme,
  type ThemeChoice,
} from '../lib/theme'

export interface ThemeApi {
  /** The theme in force right now, always light or dark. */
  theme: Theme
  /** What the student picked: light, dark, or "system" to follow the operating system. */
  choice: ThemeChoice
  setChoice: (choice: ThemeChoice) => void
  /** Flips between light and dark (an explicit choice). */
  toggle: () => void
}

export const ThemeContext = createContext<ThemeApi | null>(null)

/** The state behind the provider: the choice, the system's theme (followed live), and the theme they make. */
export function useThemeState(): ThemeApi {
  const [choice, setChoiceState] = useState<ThemeChoice>(storedChoice)
  const [system, setSystem] = useState<Theme>(systemTheme)
  const theme = resolveChoice(choice, system)

  useEffect(() => watchSystemTheme(setSystem), [])
  useEffect(() => applyTheme(theme), [theme])

  const setChoice = useCallback((next: ThemeChoice) => {
    storeThemeChoice(next)
    setChoiceState(next)
  }, [])

  const toggle = useCallback(() => setChoice(theme === 'dark' ? 'light' : 'dark'), [setChoice, theme])

  return { theme, choice, setChoice, toggle }
}

export function useTheme(): ThemeApi {
  const api = useContext(ThemeContext)
  if (!api) throw new Error('useTheme must be used inside a ThemeProvider (the Layout provides one)')
  return api
}
