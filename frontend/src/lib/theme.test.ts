import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  applyTheme,
  resolveChoice,
  resolveTheme,
  storedChoice,
  storedTheme,
  storeThemeChoice,
  systemTheme,
  THEME_KEY,
  watchSystemTheme,
} from './theme'

function systemPrefers(dark: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: dark && query.includes('dark'), media: query }))
}

beforeEach(() => {
  window.localStorage.clear()
  delete document.documentElement.dataset.theme
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('theme', () => {
  it('follows the operating system until the student chooses', () => {
    systemPrefers(true)
    expect(systemTheme()).toBe('dark')
    expect(resolveTheme()).toBe('dark')
    systemPrefers(false)
    expect(resolveTheme()).toBe('light')
  })

  it('is light when the browser cannot say what the system prefers', () => {
    vi.stubGlobal('matchMedia', undefined)
    expect(systemTheme()).toBe('light')
  })

  it('a saved choice beats the system, either way round', () => {
    systemPrefers(true)
    storeThemeChoice('light')
    expect(resolveTheme()).toBe('light')
    systemPrefers(false)
    storeThemeChoice('dark')
    expect(resolveTheme()).toBe('dark')
  })

  it('ignores a saved value that is not a theme', () => {
    window.localStorage.setItem(THEME_KEY, 'purple')
    expect(storedTheme()).toBeNull()
  })

  it('survives storage being blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(storedTheme()).toBeNull()
    expect(() => storeThemeChoice('dark')).not.toThrow()
  })

  it('applies the theme to the page root', () => {
    applyTheme('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    applyTheme('light')
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it('"system" is the choice when nothing is saved, and choosing it again forgets a saved theme', () => {
    expect(storedChoice()).toBe('system')
    storeThemeChoice('dark')
    expect(storedChoice()).toBe('dark')
    expect(window.localStorage.getItem(THEME_KEY)).toBe('dark')

    storeThemeChoice('system')
    expect(storedChoice()).toBe('system')
    expect(window.localStorage.getItem(THEME_KEY)).toBeNull()
  })

  it('resolves a choice: a theme stays as it is, and "system" takes the theme of the operating system', () => {
    expect(resolveChoice('light', 'dark')).toBe('light')
    expect(resolveChoice('dark', 'light')).toBe('dark')
    expect(resolveChoice('system', 'dark')).toBe('dark')
    expect(resolveChoice('system', 'light')).toBe('light')
  })

  it('tells you when the system switches, and stops when asked', () => {
    let listener: ((e: { matches: boolean }) => void) | null = null
    const removed = vi.fn()
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: (_: string, l: (e: { matches: boolean }) => void) => (listener = l),
      removeEventListener: removed,
    }))
    const seen: string[] = []
    const stop = watchSystemTheme((t) => seen.push(t))

    listener!({ matches: true })
    listener!({ matches: false })
    expect(seen).toEqual(['dark', 'light'])

    stop()
    expect(removed).toHaveBeenCalledWith('change', listener)
  })

  it('watching does nothing, and does not fail, when the browser cannot report the system theme', () => {
    vi.stubGlobal('matchMedia', undefined)
    const stop = watchSystemTheme(() => undefined)
    expect(() => stop()).not.toThrow()
  })
})
