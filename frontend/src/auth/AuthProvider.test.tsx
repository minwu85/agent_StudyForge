import { act, render, screen, waitFor } from '@testing-library/react'
import { AxiosError, type AxiosResponse } from 'axios'
import { useEffect } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '../services/authApi'
import type { User } from '../types/Auth'
import { AuthProvider } from './AuthProvider'
import { useAuth, type AuthApi } from './useAuth'

vi.mock('../services/authApi', () => ({ getMe: vi.fn(), login: vi.fn(), register: vi.fn(), logout: vi.fn() }))
const getMe = vi.mocked(authApi.getMe)
const login = vi.mocked(authApi.login)
const register = vi.mocked(authApi.register)
const logout = vi.mocked(authApi.logout)

const ANA: User = { id: 1, email: 'ana@example.com', display_name: 'Ana', role: 'user', avatar_colour: 'leaf', created_at: '2026-12-20T00:00:00' }
const httpError = (status: number) => new AxiosError('x', 'E', undefined, undefined, { status, data: {} } as AxiosResponse)

const holder: { current: AuthApi | null } = { current: null }
const latest = () => holder.current as AuthApi
function Probe() {
  const auth = useAuth()
  useEffect(() => {
    holder.current = auth
  })
  return <p>{`${auth.status}:${auth.user?.display_name ?? 'nobody'}`}</p>
}
const renderProvider = () => render(<AuthProvider><Probe /></AuthProvider>)

beforeEach(() => {
  getMe.mockReset().mockResolvedValue(ANA)
  login.mockReset().mockResolvedValue(ANA)
  register.mockReset().mockResolvedValue(ANA)
  logout.mockReset().mockResolvedValue()
})

describe('AuthProvider', () => {
  it('starts loading, then is signed in when the server knows the cookie', async () => {
    renderProvider()
    expect(screen.getByText('loading:nobody')).toBeInTheDocument()
    expect(await screen.findByText('signed-in:Ana')).toBeInTheDocument()
  })

  it('is signed out on 401, and also when the server cannot be reached', async () => {
    getMe.mockRejectedValue(httpError(401))
    const first = renderProvider()
    expect(await screen.findByText('signed-out:nobody')).toBeInTheDocument()
    first.unmount()

    getMe.mockRejectedValue(new Error('Network Error'))
    renderProvider()
    expect(await screen.findByText('signed-out:nobody')).toBeInTheDocument()
  })

  it('signs in only after the server says yes, and passes the refusal on', async () => {
    getMe.mockRejectedValue(httpError(401))
    renderProvider()
    await screen.findByText('signed-out:nobody')

    login.mockRejectedValueOnce(httpError(401))
    await act(async () => {
      await expect(latest().login('ana@example.com', 'wrong')).rejects.toBeDefined()
    })
    expect(screen.getByText('signed-out:nobody')).toBeInTheDocument()

    await act(async () => latest().login('ana@example.com', 'right one'))
    expect(login).toHaveBeenLastCalledWith('ana@example.com', 'right one')
    expect(screen.getByText('signed-in:Ana')).toBeInTheDocument()
  })

  it('registering signs the new user in', async () => {
    getMe.mockRejectedValue(httpError(401))
    renderProvider()
    await screen.findByText('signed-out:nobody')

    await act(async () => latest().register({ email: 'ana@example.com', display_name: 'Ana', password: 'long enough' }))
    expect(screen.getByText('signed-in:Ana')).toBeInTheDocument()
  })

  it('signing out clears the user once the server has ended the session', async () => {
    renderProvider()
    await screen.findByText('signed-in:Ana')
    await act(async () => latest().logout())
    expect(logout).toHaveBeenCalledOnce()
    expect(screen.getByText('signed-out:nobody')).toBeInTheDocument()
  })

  it('treats a 401 on sign-out as done, but stays signed in when sign-out really failed', async () => {
    renderProvider()
    await screen.findByText('signed-in:Ana')

    logout.mockRejectedValueOnce(new Error('Network Error'))
    await act(async () => {
      await expect(latest().logout()).rejects.toBeDefined()
    })
    expect(screen.getByText('signed-in:Ana')).toBeInTheDocument()

    logout.mockRejectedValueOnce(httpError(401))
    await act(async () => latest().logout())
    await waitFor(() => expect(screen.getByText('signed-out:nobody')).toBeInTheDocument())
  })
})
