import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, type AxiosResponse } from 'axios'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../../auth/AuthProvider'
import * as authApi from '../../services/authApi'
import type { User } from '../../types/Auth'
import { Register } from './Register'

vi.mock('../../services/authApi', () => ({ getMe: vi.fn(), register: vi.fn() }))
const getMe = vi.mocked(authApi.getMe)
const register = vi.mocked(authApi.register)

const ANA: User = { id: 1, email: 'ana@example.com', display_name: 'Ana', role: 'admin', avatar_colour: 'leaf', created_at: '2026-12-20T00:00:00' }

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/register']}>
      <AuthProvider>
        <Routes>
          <Route path="/register" element={<Register />} />
          <Route path="/" element={<p>home page</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

async function fill(user: ReturnType<typeof userEvent.setup>, name: string, email: string, password: string) {
  if (name) await user.type(screen.getByLabelText('Your name'), name)
  if (email) await user.type(screen.getByLabelText('Email'), email)
  if (password) {
    const field = screen.getByLabelText('Password')
    if (password.length > 64) {
      await user.click(field)
      await user.paste(password) // 129 keystrokes one by one is slow enough to time out when the whole suite runs at once
    } else {
      await user.type(field, password)
    }
  }
  await user.click(screen.getByRole('button', { name: 'Create account' }))
}

beforeEach(() => {
  getMe.mockReset().mockRejectedValue(new Error('401'))
  register.mockReset().mockResolvedValue(ANA)
})

describe('Register page', () => {
  it('has one level-1 heading, labelled fields and a password hint a screen reader reads with the field', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Create your account' })).toBeInTheDocument()
    expect(screen.getByLabelText('Your name')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription(/At least 12 characters/)
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
  })

  it.each([
    ['a missing name', '', 'ana@example.com', 'long enough pass', 'Enter your name.'],
    ['a bad email', 'Ana', 'ana@', 'long enough pass', 'Enter a valid email address.'],
    ['a short password', 'Ana', 'ana@example.com', 'short', 'Use at least 12 characters for the password.'],
    ['a very long password', 'Ana', 'ana@example.com', 'x'.repeat(129), 'Use at most 128 characters for the password.'],
  ])('checks %s before asking the server', async (_label, name, email, password, message) => {
    const user = userEvent.setup({ delay: null })
    renderPage()
    await fill(user, name, email, password)
    expect(screen.getByRole('alert')).toHaveTextContent(message)
    expect(register).not.toHaveBeenCalled()
  })

  it('creates the account with the three fields and goes Home signed in', async () => {
    const user = userEvent.setup({ delay: null })
    renderPage()
    await fill(user, 'Ana', 'ana@example.com', 'long enough pass')

    expect(register).toHaveBeenCalledWith({ email: 'ana@example.com', display_name: 'Ana', password: 'long enough pass' })
    expect(await screen.findByText('home page')).toBeInTheDocument()
  })

  it("shows the server's refusal, for example an email that is taken", async () => {
    const user = userEvent.setup({ delay: null })
    register.mockRejectedValueOnce(
      new AxiosError('x', 'E', undefined, undefined, { status: 409, data: { detail: 'An account with that email already exists.' } } as AxiosResponse),
    )
    renderPage()
    await fill(user, 'Ana', 'ana@example.com', 'long enough pass')

    expect(await screen.findByRole('alert')).toHaveTextContent('An account with that email already exists.')
    expect(screen.getByRole('button', { name: 'Create account' })).toBeEnabled()
  })
})
