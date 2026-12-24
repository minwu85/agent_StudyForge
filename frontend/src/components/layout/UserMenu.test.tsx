import { render, screen, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../../auth/AuthProvider'
import * as authApi from '../../services/authApi'
import type { User } from '../../types/Auth'
import { UserMenu } from './UserMenu'

vi.mock('../../services/authApi', () => ({ getMe: vi.fn(), logout: vi.fn() }))
const getMe = vi.mocked(authApi.getMe)
const logout = vi.mocked(authApi.logout)

const ANA: User = { id: 1, email: 'ana@example.com', display_name: 'ana maria', role: 'user', avatar_colour: 'rose', created_at: '2026-12-20T00:00:00' }

const renderMenu = () => render(<MemoryRouter><AuthProvider><UserMenu /></AuthProvider></MemoryRouter>)
const accountButton = () => screen.findByRole('button', { name: 'Account menu for ana maria' })

beforeEach(() => {
  getMe.mockReset().mockResolvedValue(ANA)
  logout.mockReset().mockResolvedValue()
})

describe('UserMenu', () => {
  it('offers a visitor a link to sign in', async () => {
    getMe.mockRejectedValue(new Error('401'))
    renderMenu()
    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('shows neither a link nor a button while it is still finding out who is signed in', () => {
    getMe.mockReturnValue(new Promise(() => undefined))
    renderMenu()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('shows the first letter of the name, upper-cased, in the avatar colour', async () => {
    renderMenu()
    const button = await accountButton()
    expect(button).toHaveTextContent('A')
    expect(button.className).toContain('bg-rose-100')
  })

  it('falls back to green for an avatar colour it does not know', async () => {
    getMe.mockResolvedValue({ ...ANA, avatar_colour: 'chartreuse' })
    renderMenu()
    expect((await accountButton()).className).toContain('bg-leaf-100')
  })

  it('opens a menu with the name and email, and closes it with Escape, handing focus back', async () => {
    const user = userEvent.setup()
    renderMenu()
    const button = await accountButton()
    expect(button).toHaveAttribute('aria-expanded', 'false')

    await user.click(button)
    const menu = screen.getByRole('menu', { name: 'Account' })
    expect(menu).toHaveTextContent('ana maria')
    expect(menu).toHaveTextContent('ana@example.com')
    expect(button).toHaveAttribute('aria-expanded', 'true')

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(button).toHaveFocus()
  })

  it('closes when you click elsewhere', async () => {
    const user = userEvent.setup()
    renderMenu()
    await user.click(await accountButton())
    await user.click(document.body)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('links to the profile page and closes when it is chosen', async () => {
    const user = userEvent.setup()
    renderMenu()
    await user.click(await accountButton())
    const link = screen.getByRole('menuitem', { name: /Profile/ })
    expect(link).toHaveAttribute('href', '/profile')
    await user.click(link)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('shows an owner a link to manage accounts, and nobody else', async () => {
    const user = userEvent.setup()
    getMe.mockResolvedValue({ ...ANA, role: 'admin' })
    renderMenu()
    await user.click(await accountButton())
    expect(screen.getByRole('menuitem', { name: /Manage accounts/ })).toHaveAttribute('href', '/admin/users')
  })

  it('does not show an ordinary member that link', async () => {
    const user = userEvent.setup()
    renderMenu()
    await user.click(await accountButton())
    expect(screen.queryByRole('menuitem', { name: /Manage accounts/ })).not.toBeInTheDocument()
  })

  it('signs out through the server and then shows "Sign in"', async () => {
    const user = userEvent.setup()
    renderMenu()
    await user.click(await accountButton())
    await user.click(screen.getByRole('menuitem', { name: /Sign out/ }))

    expect(logout).toHaveBeenCalledOnce()
    expect(await screen.findByRole('link', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('stays signed in, and says so, when signing out fails', async () => {
    const user = userEvent.setup()
    logout.mockRejectedValue(new Error('Network Error'))
    renderMenu()
    await user.click(await accountButton())
    await user.click(screen.getByRole('menuitem', { name: /Sign out/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not sign out')
    expect(screen.getByRole('menu')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument()
  })
})

describe('UserMenu: when focus moves away', () => {
  it('closes, so nothing is left open under a dialog or behind the page', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <AuthProvider>
          <UserMenu />
          <input aria-label="somewhere else" />
        </AuthProvider>
      </MemoryRouter>,
    )
    await user.click(await accountButton())

    act(() => screen.getByLabelText('somewhere else').focus())

    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('stays open while focus is inside it, and when a click lands on its plain text', async () => {
    const user = userEvent.setup()
    renderMenu()
    await user.click(await accountButton())

    await user.tab()
    expect(screen.getByRole('menuitem', { name: 'Profile' })).toHaveFocus()
    await user.click(screen.getByText('ana@example.com'))

    expect(screen.getByRole('menu')).toBeInTheDocument()
  })
})
