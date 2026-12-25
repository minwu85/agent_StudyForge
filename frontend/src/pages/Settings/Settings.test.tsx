import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../../auth/AuthProvider'
import { Layout } from '../../components/layout/Layout'
import { ThemeProvider } from '../../components/layout/ThemeProvider'
import { GOAL_KEY } from '../../lib/dailyGoal'
import { THEME_KEY } from '../../lib/theme'
import { Settings } from './Settings'

// The layout's account menu asks who is signed in; here nobody is.
vi.mock('../../services/authApi', () => ({ getMe: vi.fn(async () => Promise.reject(new Error('401'))) }))
vi.mock('../../services/aiApi', () => ({ getAiStatus: vi.fn(() => new Promise(() => {})), setAiEnabled: vi.fn() }))

/** A matchMedia that reports a system theme and lets the test change it, as an operating system would. */
function fakeSystem(initialDark: boolean) {
  const listeners = new Set<(e: { matches: boolean }) => void>()
  let dark = initialDark
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return dark && query.includes('dark')
    },
    addEventListener: (_: string, l: (e: { matches: boolean }) => void) => listeners.add(l),
    removeEventListener: (_: string, l: (e: { matches: boolean }) => void) => listeners.delete(l),
  }))
  return {
    switchTo(next: 'dark' | 'light') {
      dark = next === 'dark'
      act(() => listeners.forEach((l) => l({ matches: dark })))
    },
    listenerCount: () => listeners.size,
  }
}

const renderSettings = () =>
  render(
    <ThemeProvider>
      <Settings />
    </ThemeProvider>,
  )

const radio = (name: string) => screen.getByRole('radio', { name: new RegExp(`^${name}`) })
const appliedTheme = () => document.documentElement.dataset.theme

beforeEach(() => {
  window.localStorage.clear()
  delete document.documentElement.dataset.theme
})
afterEach(() => vi.unstubAllGlobals())

describe('Settings: appearance', () => {
  it('offers light, dark and "match my system", and starts on the system choice', () => {
    fakeSystem(false)
    renderSettings()
    expect(screen.getAllByRole('radio')).toHaveLength(3)
    expect(radio('Match my system')).toBeChecked()
    expect(appliedTheme()).toBe('light')
  })

  it('starts on a saved choice', () => {
    fakeSystem(false)
    window.localStorage.setItem(THEME_KEY, 'dark')
    renderSettings()
    expect(radio('Dark')).toBeChecked()
    expect(appliedTheme()).toBe('dark')
  })

  it('applies and saves a choice straight away', async () => {
    const user = userEvent.setup()
    fakeSystem(false)
    renderSettings()

    await user.click(radio('Dark'))
    expect(appliedTheme()).toBe('dark')
    expect(window.localStorage.getItem(THEME_KEY)).toBe('dark')

    await user.click(radio('Light'))
    expect(appliedTheme()).toBe('light')
    expect(window.localStorage.getItem(THEME_KEY)).toBe('light')
  })

  it('"Match my system" forgets the saved choice and follows the system, even while the page is open', async () => {
    const user = userEvent.setup()
    const system = fakeSystem(true)
    window.localStorage.setItem(THEME_KEY, 'light')
    renderSettings()
    expect(appliedTheme()).toBe('light') // a saved choice beats the system

    await user.click(radio('Match my system'))
    expect(window.localStorage.getItem(THEME_KEY)).toBeNull()
    expect(appliedTheme()).toBe('dark') // now the system's

    system.switchTo('light')
    expect(appliedTheme()).toBe('light')
    system.switchTo('dark')
    expect(appliedTheme()).toBe('dark')
  })

  it('ignores system changes once a theme is chosen, and stops listening when the page closes', async () => {
    const user = userEvent.setup()
    const system = fakeSystem(false)
    const { unmount } = renderSettings()
    await user.click(radio('Light'))

    system.switchTo('dark')
    expect(appliedTheme()).toBe('light')

    unmount()
    expect(system.listenerCount()).toBe(0)
  })
})

describe('Settings: daily goal', () => {
  it('shows the saved goal and changes it within one to ten, remembering it', async () => {
    const user = userEvent.setup()
    window.localStorage.setItem(GOAL_KEY, '2')
    renderSettings()
    expect(screen.getByText('2 quizzes a day')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Raise daily goal' }))
    expect(screen.getByText('3 quizzes a day')).toBeInTheDocument()
    expect(window.localStorage.getItem(GOAL_KEY)).toBe('3')

    await user.click(screen.getByRole('button', { name: 'Lower daily goal' }))
    await user.click(screen.getByRole('button', { name: 'Lower daily goal' }))
    expect(screen.getByText('1 quiz a day')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lower daily goal' })).toBeDisabled()
  })

  it('stops at ten', () => {
    window.localStorage.setItem(GOAL_KEY, '10')
    renderSettings()
    expect(screen.getByRole('button', { name: 'Raise daily goal' })).toBeDisabled()
  })
})

describe('Settings: AI answers', () => {
  it('has the AI answers card, and no longer says nothing can be sent anywhere', () => {
    renderSettings()
    expect(screen.getByRole('region', { name: 'AI answers' })).toBeInTheDocument()
    expect(screen.getByText(/The AI answers switch belongs to your account/)).toBeInTheDocument()
    expect(screen.queryByText(/nothing is sent anywhere/)).not.toBeInTheDocument()
  })
})

describe('Settings: shortcuts and reset', () => {
  it('lists the keyboard shortcuts', () => {
    renderSettings()
    const list = screen.getByRole('region', { name: 'Keyboard shortcuts' })
    for (const keys of ['Ctrl or Cmd + K', 'A, B, C, D', 'Left and Right arrows', 'F', 'Esc']) {
      expect(list).toHaveTextContent(keys)
    }
  })

  it('asks before resetting, and Cancel changes nothing', async () => {
    const user = userEvent.setup()
    fakeSystem(false)
    window.localStorage.setItem(THEME_KEY, 'dark')
    window.localStorage.setItem(GOAL_KEY, '4')
    renderSettings()

    await user.click(screen.getByRole('button', { name: 'Reset my preferences' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Reset your preferences?')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(window.localStorage.getItem(THEME_KEY)).toBe('dark')
    expect(window.localStorage.getItem(GOAL_KEY)).toBe('4')
  })

  it('resets the theme to the system and the goal to one, and leaves everything else alone', async () => {
    const user = userEvent.setup()
    fakeSystem(false)
    window.localStorage.setItem(THEME_KEY, 'dark')
    window.localStorage.setItem(GOAL_KEY, '4')
    window.localStorage.setItem('something.else', 'keep me')
    renderSettings()

    await user.click(screen.getByRole('button', { name: 'Reset my preferences' }))
    await user.click(screen.getByRole('button', { name: 'Yes, reset' }))

    expect(window.localStorage.getItem(THEME_KEY)).toBeNull()
    expect(window.localStorage.getItem(GOAL_KEY)).toBeNull()
    expect(window.localStorage.getItem('something.else')).toBe('keep me')
    expect(radio('Match my system')).toBeChecked()
    expect(appliedTheme()).toBe('light')
    expect(screen.getByText('1 quiz a day')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('Settings inside the app shell', () => {
  it('shares the theme with the top-bar toggle, so the two never disagree', async () => {
    const user = userEvent.setup()
    fakeSystem(false)
    render(
      <MemoryRouter initialEntries={['/settings']}>
        <AuthProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/settings" element={<Settings />} />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    )
    expect(radio('Match my system')).toBeChecked()

    await user.click(screen.getAllByRole('button', { name: 'Switch to dark mode' })[0])
    expect(radio('Dark')).toBeChecked()

    await user.click(radio('Light'))
    expect(screen.getAllByRole('button', { name: 'Switch to dark mode' })).toHaveLength(2)
    expect(appliedTheme()).toBe('light')
  })
})

describe('Settings page: the reset question', () => {
  const ask = async () => {
    const user = userEvent.setup()
    window.localStorage.setItem(GOAL_KEY, '4')
    renderSettings()
    await user.click(screen.getByRole('button', { name: 'Reset my preferences' }))
    return user
  }

  it('focuses the safe button, and gives focus back when cancelled', async () => {
    const user = await ask()
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.getByRole('button', { name: 'Reset my preferences' })).toHaveFocus()
  })

  it('ignores the second click of a double click on either answer', async () => {
    await ask()

    fireEvent.click(screen.getByRole('button', { name: 'Yes, reset' }), { detail: 2 })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }), { detail: 2 })

    expect(window.localStorage.getItem(GOAL_KEY)).toBe('4')
    expect(screen.getByRole('alert')).toBeInTheDocument()
  })
})
