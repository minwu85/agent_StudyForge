import { render, screen, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, type AxiosResponse } from 'axios'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../../auth/AuthProvider'
import * as authApi from '../../services/authApi'
import type { User } from '../../types/Auth'
import { UserMenu } from '../../components/layout/UserMenu'
import { Profile } from './Profile'
import { deferred } from '../../test/deferred'

vi.mock('../../services/authApi', () => ({
  getMe: vi.fn(),
  logout: vi.fn(),
  logoutAll: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
}))
const getMe = vi.mocked(authApi.getMe)
const logout = vi.mocked(authApi.logout)
const logoutAll = vi.mocked(authApi.logoutAll)
const updateProfile = vi.mocked(authApi.updateProfile)
const changePassword = vi.mocked(authApi.changePassword)

const ANA: User = { id: 1, email: 'ana@example.com', display_name: 'Ana', role: 'user', avatar_colour: 'leaf', created_at: '2026-12-01T10:00:00' }
const refused = (status: number, detail: string) =>
  new AxiosError('x', 'E', undefined, undefined, { status, data: { detail } } as AxiosResponse)

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/profile']}>
      <AuthProvider>
        <Routes>
          <Route path="/profile" element={<Profile />} />
          <Route path="/login" element={<p>login page</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )

const details = () => screen.findByRole('region', { name: 'Your details' })
const passwordCard = () => screen.findByRole('region', { name: 'Password' })

beforeEach(() => {
  getMe.mockReset().mockResolvedValue(ANA)
  logout.mockReset().mockResolvedValue()
  logoutAll.mockReset().mockResolvedValue(2)
  updateProfile.mockReset().mockImplementation(async (changes) => ({ ...ANA, ...changes }))
  changePassword.mockReset().mockResolvedValue()
})

describe('Profile page: who is looking', () => {
  it('asks a visitor to sign in, and comes back here afterwards', async () => {
    getMe.mockRejectedValue(new Error('401'))
    renderPage()
    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login?next=/profile')
    expect(screen.getByRole('heading', { level: 1, name: 'Profile' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Password' })).not.toBeInTheDocument()
  })

  it('says it is loading, with the heading already there, while it finds out who is signed in', () => {
    getMe.mockReturnValue(new Promise(() => undefined))
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Profile' })).toBeInTheDocument()
    expect(screen.getByText('Loading…')).toBeInTheDocument()
  })

  it('shows the email and the join date, with the name filled in', async () => {
    renderPage()
    const card = await details()
    expect(within(card).getByText('ana@example.com')).toBeInTheDocument()
    expect(within(card).getByText('1 Dec 2026')).toBeInTheDocument()
    expect(within(card).getByLabelText('Your name')).toHaveValue('Ana')
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })
})

describe('Profile page: details', () => {
  it('cannot save until something has changed', async () => {
    const user = userEvent.setup()
    renderPage()
    const card = await details()
    const save = within(card).getByRole('button', { name: 'Save changes' })
    expect(save).toBeDisabled()

    await user.type(within(card).getByLabelText('Your name'), 'h')
    expect(save).toBeEnabled()
    await user.type(within(card).getByLabelText('Your name'), '{Backspace}')
    expect(save).toBeDisabled()
  })

  it('shows which colour is picked, and picking another moves the mark', async () => {
    const user = userEvent.setup()
    renderPage()
    const card = await details()
    expect(within(card).getByRole('radio', { name: 'Green' })).toBeChecked()
    await user.click(within(card).getByRole('radio', { name: 'Pink' }))
    expect(within(card).getByRole('radio', { name: 'Pink' })).toBeChecked()
    expect(within(card).getByRole('radio', { name: 'Green' })).not.toBeChecked()
  })

  it('saves the name and colour, says so, and keeps the new values', async () => {
    const user = userEvent.setup()
    renderPage()
    const card = await details()
    await user.clear(within(card).getByLabelText('Your name'))
    await user.type(within(card).getByLabelText('Your name'), 'Ana Maria')
    await user.click(within(card).getByRole('radio', { name: 'Pink' }))
    await user.click(within(card).getByRole('button', { name: 'Save changes' }))

    expect(updateProfile).toHaveBeenCalledWith({ display_name: 'Ana Maria', avatar_colour: 'rose' })
    expect(await within(card).findByRole('status')).toHaveTextContent('Saved.')
    expect(within(card).getByLabelText('Your name')).toHaveValue('Ana Maria')
    expect(within(card).getByRole('button', { name: 'Save changes' })).toBeDisabled() // nothing left to save
  })

  it('updates the account menu in the top bar at once, because the name and colour are shared state', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/profile']}>
        <AuthProvider>
          <UserMenu />
          <Routes>
            <Route path="/profile" element={<Profile />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    )
    const card = await details()
    expect(screen.getByRole('button', { name: 'Account menu for Ana' })).toHaveTextContent('A')

    await user.clear(within(card).getByLabelText('Your name'))
    await user.type(within(card).getByLabelText('Your name'), 'Zoe')
    await user.click(within(card).getByRole('radio', { name: 'Purple' }))
    await user.click(within(card).getByRole('button', { name: 'Save changes' }))

    const menuButton = await screen.findByRole('button', { name: 'Account menu for Zoe' })
    expect(menuButton).toHaveTextContent('Z')
    expect(menuButton.className).toContain('bg-violet-100')
  })

  it('does not send a blank name', async () => {
    const user = userEvent.setup()
    renderPage()
    const card = await details()
    await user.clear(within(card).getByLabelText('Your name'))
    await user.click(within(card).getByRole('button', { name: 'Save changes' }))
    expect(within(card).getByRole('alert')).toHaveTextContent('Enter your name.')
    expect(updateProfile).not.toHaveBeenCalled()
  })

  it("shows the server's refusal", async () => {
    const user = userEvent.setup()
    updateProfile.mockRejectedValueOnce(refused(422, 'Pick one of: leaf, sky.'))
    renderPage()
    const card = await details()
    await user.click(within(card).getByRole('radio', { name: 'Blue' }))
    await user.click(within(card).getByRole('button', { name: 'Save changes' }))
    expect(await within(card).findByRole('alert')).toHaveTextContent('Pick one of: leaf, sky.')
  })
})

describe('Profile page: password', () => {
  async function fill(user: ReturnType<typeof userEvent.setup>, current: string, next: string, again: string) {
    const card = await passwordCard()
    if (current) await user.type(within(card).getByLabelText('Current password'), current)
    if (next) await user.type(within(card).getByLabelText('New password'), next)
    if (again) await user.type(within(card).getByLabelText('Repeat new password'), again)
    await user.click(within(card).getByRole('button', { name: 'Change password' }))
    return card
  }

  it.each([
    ['no current password', '', 'a brand new one', 'a brand new one', 'Enter your current password.'],
    ['a short new password', 'old password', 'short', 'short', 'Use at least 12 characters for the new password.'],
    ['two different new passwords', 'old password', 'a brand new one', 'a brand new two', 'The two new passwords do not match.'],
  ])('checks %s before asking the server', async (_label, current, next, again, message) => {
    const user = userEvent.setup()
    renderPage()
    const card = await fill(user, current, next, again)
    expect(within(card).getByRole('alert')).toHaveTextContent(message)
    expect(changePassword).not.toHaveBeenCalled()
  })

  it('changes the password, says other devices were signed out, and empties the fields', async () => {
    const user = userEvent.setup()
    renderPage()
    const card = await fill(user, 'old password', 'a brand new one', 'a brand new one')

    expect(changePassword).toHaveBeenCalledWith('old password', 'a brand new one')
    expect(await within(card).findByRole('status')).toHaveTextContent('Password changed. Your other devices were signed out.')
    expect(within(card).getByLabelText('Current password')).toHaveValue('')
    expect(within(card).getByLabelText('New password')).toHaveValue('')
  })

  it("shows the server's words when the current password is wrong", async () => {
    const user = userEvent.setup()
    changePassword.mockRejectedValueOnce(refused(400, 'Your current password is incorrect.'))
    renderPage()
    const card = await fill(user, 'wrong one', 'a brand new one', 'a brand new one')
    expect(await within(card).findByRole('alert')).toHaveTextContent('Your current password is incorrect.')
    expect(within(card).getByLabelText('New password')).toHaveValue('a brand new one') // kept, so the user can correct the other field
  })
})

describe('Profile page: sign out everywhere', () => {
  const sessions = () => screen.findByRole('region', { name: 'Where you are signed in' })

  it('asks first, and cancelling does nothing', async () => {
    const user = userEvent.setup()
    renderPage()
    const card = await sessions()
    await user.click(within(card).getByRole('button', { name: 'Sign out everywhere' }))
    expect(within(card).getByText(/including this one/)).toBeInTheDocument()
    expect(logoutAll).not.toHaveBeenCalled()

    await user.click(within(card).getByRole('button', { name: 'Cancel' }))
    expect(within(card).getByRole('button', { name: 'Sign out everywhere' })).toBeInTheDocument()
    expect(logoutAll).not.toHaveBeenCalled()
  })

  it('ends every session, signs this browser out and goes to the sign-in page', async () => {
    const user = userEvent.setup()
    renderPage()
    const card = await sessions()
    await user.click(within(card).getByRole('button', { name: 'Sign out everywhere' }))
    await user.click(within(card).getByRole('button', { name: 'Yes, sign out everywhere' }))

    expect(logoutAll).toHaveBeenCalledOnce()
    expect(await screen.findByText('login page')).toBeInTheDocument()
  })

  it('stays put and says so when it could not', async () => {
    const user = userEvent.setup()
    logoutAll.mockRejectedValueOnce(new Error('Network Error'))
    renderPage()
    const card = await sessions()
    await user.click(within(card).getByRole('button', { name: 'Sign out everywhere' }))
    await user.click(within(card).getByRole('button', { name: 'Yes, sign out everywhere' }))

    expect(await within(card).findByRole('alert')).toHaveTextContent(/Could not sign out/)
    expect(screen.queryByText('login page')).not.toBeInTheDocument()
  })
})

describe('Profile page: signing out everywhere', () => {
  const ask = async () => {
    const user = userEvent.setup({ delay: null })
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Sign out everywhere' }))
    return user
  }

  it('focuses the safe button and gives focus back on cancel', async () => {
    const user = await ask()
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.getByRole('button', { name: 'Sign out everywhere' })).toHaveFocus()
  })

  it('ignores the second click of a double click', async () => {
    await ask()

    fireEvent.click(screen.getByRole('button', { name: 'Yes, sign out everywhere' }), { detail: 2 })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }), { detail: 2 })

    expect(logoutAll).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Yes, sign out everywhere' })).toBeInTheDocument()
  })

  it('sends one request however often it is pressed', async () => {
    const slow = deferred<number>()
    logoutAll.mockReturnValue(slow.promise)
    const user = await ask()

    await user.click(screen.getByRole('button', { name: 'Yes, sign out everywhere' }))
    await user.click(screen.getByRole('button', { name: 'Yes, sign out everywhere' }))

    expect(logoutAll).toHaveBeenCalledTimes(1)
  })
})
