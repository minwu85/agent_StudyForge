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

/** What the student picked: a theme, or "system" to follow the operating system (nothing stored). */
export type ThemeChoice = Theme | 'system'

export function storedChoice(): ThemeChoice {
  return storedTheme() ?? 'system'
}

/** Remembers a choice. "system" removes the saved value, so the page follows the system again. */
export function storeThemeChoice(choice: ThemeChoice): void {
  try {
    if (choice === 'system') window.localStorage.removeItem(THEME_KEY)
    else window.localStorage.setItem(THEME_KEY, choice)
  } catch {
    // Blocked storage only means the choice is forgotten on the next visit.
  }
}

export function resolveChoice(choice: ThemeChoice, system: Theme): Theme {
  return choice === 'system' ? system : choice
}

/** Calls back whenever the operating system switches between light and dark; returns a way to stop listening. */
export function watchSystemTheme(onChange: (theme: Theme) => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => undefined
  const query = window.matchMedia('(prefers-color-scheme: dark)')
  const listener = (event: { matches: boolean }) => onChange(event.matches ? 'dark' : 'light')
  query.addEventListener('change', listener)
  return () => query.removeEventListener('change', listener)
}
