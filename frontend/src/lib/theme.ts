/**
 * Light or dark. A choice the student made wins; until they make one the page follows the operating system. The
 * choice is kept in this browser only. `index.html` repeats the first half of `resolveTheme` before React loads, so
 * a dark page never flashes white.
 */

export type Theme = 'light' | 'dark'

export const THEME_KEY = 'studyforge.theme'

function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark'
}

export function storedTheme(): Theme | null {
  try {
    const value = window.localStorage.getItem(THEME_KEY)
    return isTheme(value) ? value : null
  } catch {
    return null
  }
}

export function systemTheme(): Theme {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

export function resolveTheme(): Theme {
  return storedTheme() ?? systemTheme()
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme
}

export function storeTheme(theme: Theme): void {
  try {
    window.localStorage.setItem(THEME_KEY, theme)
  } catch {
    // Blocked storage only means the choice is forgotten on the next visit.
  }
}
