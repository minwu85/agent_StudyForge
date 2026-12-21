import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, type AxiosResponse } from 'axios'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../../auth/AuthProvider'
import * as authApi from '../../services/authApi'
import type { User } from '../../types/Auth'
import { Login } from './Login'

vi.mock('../../services/authApi', () => ({ getMe: vi.fn(), login: vi.fn() }))
const getMe = vi.mocked(authApi.getMe)
const login = vi.mocked(authApi.login)

const ANA: User = { id: 1, email: 'ana@example.com', display_name: 'Ana', role: 'user', avatar_colour: 'leaf', created_at: '2026-12-20T00:00:00' }
const refused = (detail: string) => new AxiosError('x', 'E', undefined, undefined, { status: 401, data: { detail } } as AxiosResponse)

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<p>register page</p>} />
          <Route path="/" element={<p>home page</p>} />
          <Route path="/topics" element={<p>topics page</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>, email: string, password: string) {
  if (email) await user.type(screen.getByLabelText('Email'), email)
  if (password) await user.type(screen.getByLabelText('Password'), password)
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
}

beforeEach(() => {
  getMe.mockReset().mockRejectedValue(new Error('401'))
  login.mockReset().mockResolvedValue(ANA)
})

describe('Login page', () => {
  it('shows the server’s message for an account an owner has turned off', async () => {
    const user = userEvent.setup({ delay: null })
    const off = 'This account has been turned off. Ask the owner to turn it back on.'
    login.mockRejectedValueOnce(new AxiosError('x', 'E', undefined, undefined, { status: 403, data: { detail: off } } as AxiosResponse))
    renderAt('/login')
    await fillAndSubmit(user, 'ana@example.com', 'a long enough passphrase')
    expect(await screen.findByRole('alert')).toHaveTextContent(off)
    expect(screen.queryByText('home page')).not.toBeInTheDocument()
  })

  it('has one level-1 heading, labelled fields, and a way to the register page', async () => {
    renderAt('/login')
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password')
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/register')
  })

  it('shows and hides the password on request', async () => {
    const user = userEvent.setup({ delay: null })
    renderAt('/login')
    await user.click(screen.getByRole('button', { name: 'Show password' }))
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text')
    await user.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password')
  })

  it('says what is wrong before asking the server: a bad email, then a missing password', async () => {
    const user = userEvent.setup({ delay: null })
    renderAt('/login')

    await fillAndSubmit(user, 'not-an-email', 'secret words')
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid email address.')

    await user.clear(screen.getByLabelText('Email'))
    await user.clear(screen.getByLabelText('Password'))
    await user.type(screen.getByLabelText('Email'), 'ana@example.com')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter your password.')
    expect(login).not.toHaveBeenCalled()
  })

  it('signs in with what was typed and goes Home', async () => {
    const user = userEvent.setup({ delay: null })
    renderAt('/login')
    await fillAndSubmit(user, 'ana@example.com', 'secret words')

    expect(login).toHaveBeenCalledWith('ana@example.com', 'secret words')
    expect(await screen.findByText('home page')).toBeInTheDocument()
  })

  it('goes to the page the user was trying to reach', async () => {
    const user = userEvent.setup({ delay: null })
    renderAt('/login?next=/topics')
    await fillAndSubmit(user, 'ana@example.com', 'secret words')
    expect(await screen.findByText('topics page')).toBeInTheDocument()
  })

  it('does not follow a "next" that leaves the app', async () => {
    const user = userEvent.setup({ delay: null })
    renderAt('/login?next=//evil.example')
    await fillAndSubmit(user, 'ana@example.com', 'secret words')
    expect(await screen.findByText('home page')).toBeInTheDocument()
  })

  it("shows the server's refusal in an alert and lets the user try again", async () => {
    const user = userEvent.setup({ delay: null })
    login.mockRejectedValueOnce(refused('Incorrect email or password.'))
    renderAt('/login')
    await fillAndSubmit(user, 'ana@example.com', 'wrong words')

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password.')
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled()
  })

  it('says the backend may be down when there was no answer at all', async () => {
    const user = userEvent.setup({ delay: null })
    login.mockRejectedValueOnce(new Error('Network Error'))
    renderAt('/login')
    await fillAndSubmit(user, 'ana@example.com', 'secret words')
    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not reach the server/)
  })

  it('disables the button and says so while waiting', async () => {
    const user = userEvent.setup({ delay: null })
    login.mockReturnValue(new Promise(() => undefined))
    renderAt('/login')
    await fillAndSubmit(user, 'ana@example.com', 'secret words')
    expect(screen.getByRole('button', { name: 'Signing in…' })).toBeDisabled()
  })

  it('sends someone who is already signed in straight on', async () => {
    getMe.mockResolvedValue(ANA)
    renderAt('/login?next=/topics')
    expect(await screen.findByText('topics page')).toBeInTheDocument()
  })

  // The sign-in pages sit outside the app layout, which is what normally applies the theme.
  it('applies the saved theme, so dark mode also works before signing in', () => {
    window.localStorage.setItem('studyforge.theme', 'dark')
    renderAt('/login')
    expect(document.documentElement.dataset.theme).toBe('dark')
    delete document.documentElement.dataset.theme
    window.localStorage.clear()
  })

  it('keeps the destination when going to the register page', () => {
    renderAt('/login?next=/topics')
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/register?next=%2Ftopics')
  })
})
