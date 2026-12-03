import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyTheme, resolveTheme, storedTheme, storeTheme, systemTheme, THEME_KEY } from './theme'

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
    storeTheme('light')
    expect(resolveTheme()).toBe('light')
    systemPrefers(false)
    storeTheme('dark')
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
    expect(() => storeTheme('dark')).not.toThrow()
  })

  it('applies the theme to the page root', () => {
    applyTheme('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    applyTheme('light')
    expect(document.documentElement.dataset.theme).toBe('light')
  })
})
