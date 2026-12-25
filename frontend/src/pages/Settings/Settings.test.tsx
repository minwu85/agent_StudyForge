import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../../auth/AuthProvider'
import { Layout } from '../../components/layout/Layout'
import { ThemeProvider } from '../../components/layout/ThemeProvider'
import { THEME_KEY } from '../../lib/theme'
import * as preferenceApi from '../../services/preferenceApi'
import { Settings } from './Settings'

// The layout's account menu asks who is signed in; here nobody is.
vi.mock('../../services/authApi', () => ({ getMe: vi.fn(async () => Promise.reject(new Error('401'))) }))
vi.mock('../../services/aiApi', () => ({ getAiStatus: vi.fn(() => new Promise(() => {})), setAiEnabled: vi.fn() }))
// The message switches have their own tests (MessageChoices.test.tsx); here they stay loading.
vi.mock('../../services/messageApi', () => ({
  getMessageSettings: vi.fn(() => new Promise(() => {})),
  setMessageWanted: vi.fn(),
  getUnreadCount: vi.fn(async () => 0),
}))
vi.mock('../../services/preferenceApi', () => ({ getDailyGoal: vi.fn(), saveDailyGoal: vi.fn() }))
const getDailyGoal = vi.mocked(preferenceApi.getDailyGoal)
const saveDailyGoal = vi.mocked(preferenceApi.saveDailyGoal)
/** The account has this goal. */
const withGoal = (goal: number) => getDailyGoal.mockResolvedValue({ daily_goal: goal })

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
  getDailyGoal.mockReset().mockResolvedValue({ daily_goal: null })
  saveDailyGoal.mockReset().mockImplementation(async (goal) => ({ daily_goal: goal }))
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
  it('shows the saved goal and changes it within one to ten, saving it', async () => {
    const user = userEvent.setup()
    withGoal(2)
    renderSettings()
    expect(await screen.findByText('2 quizzes a day')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Raise daily goal' }))
    expect(screen.getByText('3 quizzes a day')).toBeInTheDocument()
    await vi.waitFor(() => expect(saveDailyGoal).toHaveBeenLastCalledWith(3))

    await user.click(screen.getByRole('button', { name: 'Lower daily goal' }))
    await user.click(screen.getByRole('button', { name: 'Lower daily goal' }))
    expect(screen.getByText('1 quiz a day')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lower daily goal' })).toBeDisabled()
  })

  it('stops at ten', async () => {
    withGoal(10)
    renderSettings()
    await screen.findByText('10 quizzes a day')
    expect(screen.getByRole('button', { name: 'Raise daily goal' })).toBeDisabled()
  })
})

describe('Settings: the goal while the server is out of reach', () => {
  it('cannot be changed before it has loaded', () => {
    getDailyGoal.mockReturnValue(new Promise(() => {}))
    renderSettings()

    expect(screen.getByText('Loading…')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Raise daily goal' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Lower daily goal' })).toBeDisabled()
  })

  it('cannot be changed, and Reset leaves it alone, when it could not be loaded', async () => {
    const user = userEvent.setup()
    getDailyGoal.mockRejectedValue(new Error('offline'))
    renderSettings()
    expect(await screen.findByText(/goal could not be loaded/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Reset my preferences' }))
    await user.click(screen.getByRole('button', { name: 'Yes, reset' }))

    expect(screen.getByRole('button', { name: 'Raise daily goal' })).toBeDisabled()
    expect(saveDailyGoal).not.toHaveBeenCalled()
  })

  it('says when a change could not be saved', async () => {
    const user = userEvent.setup()
    withGoal(3)
    saveDailyGoal.mockRejectedValue(new Error('offline'))
    renderSettings()
    await screen.findByText('3 quizzes a day')

    await user.click(screen.getByRole('button', { name: 'Raise daily goal' }))

    expect(await screen.findByText('Could not save your goal. It is unchanged.')).toBeInTheDocument()
    expect(screen.getByText('3 quizzes a day')).toBeInTheDocument()
  })
})

describe('Settings: AI answers', () => {
  it('has the AI answers card, and no longer says nothing can be sent anywhere', () => {
    renderSettings()
    expect(screen.getByRole('region', { name: 'AI answers' })).toBeInTheDocument()
    expect(screen.getByText(/the AI answers switch belong to your account/)).toBeInTheDocument()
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
    withGoal(4)
    renderSettings()
    await screen.findByText('4 quizzes a day')

    await user.click(screen.getByRole('button', { name: 'Reset my preferences' }))
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Reset your preferences?')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(window.localStorage.getItem(THEME_KEY)).toBe('dark')
    expect(saveDailyGoal).not.toHaveBeenCalled()
    expect(screen.getByText('4 quizzes a day')).toBeInTheDocument()
  })

  it('resets the theme to the system and the goal to one, and leaves everything else alone', async () => {
    const user = userEvent.setup()
    fakeSystem(false)
    window.localStorage.setItem(THEME_KEY, 'dark')
    withGoal(4)
    window.localStorage.setItem('something.else', 'keep me')
    renderSettings()
    await screen.findByText('4 quizzes a day')

    await user.click(screen.getByRole('button', { name: 'Reset my preferences' }))
    await user.click(screen.getByRole('button', { name: 'Yes, reset' }))

    expect(window.localStorage.getItem(THEME_KEY)).toBeNull()
    await vi.waitFor(() => expect(saveDailyGoal).toHaveBeenCalledWith(1))
    expect(window.localStorage.getItem('something.else')).toBe('keep me')
    expect(radio('Match my system')).toBeChecked()
    expect(appliedTheme()).toBe('light')
    expect(screen.getByText('1 quiz a day')).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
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
    withGoal(4)
    renderSettings()
    await screen.findByText('4 quizzes a day')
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

    expect(saveDailyGoal).not.toHaveBeenCalled()
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
  })
})
