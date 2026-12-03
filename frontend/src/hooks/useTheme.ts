import { useCallback, useState } from 'react'
import { applyTheme, resolveTheme, storeTheme, type Theme } from '../lib/theme'

/** The current theme and a way to flip it. Flipping applies it to the page and remembers it. */
export function useTheme(): { theme: Theme; toggle: () => void } {
  const [theme, setTheme] = useState<Theme>(() => {
    const initial = resolveTheme()
    applyTheme(initial)
    return initial
  })

  const toggle = useCallback(() => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    applyTheme(next)
    storeTheme(next)
    setTheme(next)
  }, [theme])

  return { theme, toggle }
}
