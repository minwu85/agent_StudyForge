import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { statusOf } from '../lib/apiError'
import * as authApi from '../services/authApi'
import type { RegisterInput, User } from '../types/Auth'

export type AuthStatus = 'loading' | 'signed-in' | 'signed-out'

export interface AuthApi {
  status: AuthStatus
  user: User | null
  /** Each of these changes the state only after the server has said yes; a refusal is thrown to the caller. */
  login: (email: string, password: string) => Promise<void>
  register: (input: RegisterInput) => Promise<void>
  logout: () => Promise<void>
  /** For the profile page, after the user changed their own details. */
  setUser: (user: User) => void
}

export const AuthContext = createContext<AuthApi | null>(null)

export function useAuthState(): AuthApi {
  const [user, setUser] = useState<User | null>(null)
  const [status, setStatus] = useState<AuthStatus>('loading')

  useEffect(() => {
    let cancelled = false
    authApi
      .getMe()
      .then((me) => {
        if (cancelled) return
        setUser(me)
        setStatus('signed-in')
      })
      // 401 is the normal "nobody is signed in"; any other failure (server down) also leaves the visitor signed out,
      // without an error banner, because the rest of the app still works for a visitor in this version.
      .catch(() => {
        if (!cancelled) setStatus('signed-out')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const signedIn = useCallback((me: User) => {
    setUser(me)
    setStatus('signed-in')
  }, [])

  const login = useCallback(async (email: string, password: string) => signedIn(await authApi.login(email, password)), [signedIn])
  const register = useCallback(async (input: RegisterInput) => signedIn(await authApi.register(input)), [signedIn])

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } catch (error) {
      // 401: the session had already ended, which is what was asked for. Anything else: still signed in, so say so.
      if (statusOf(error) !== 401) throw error
    }
    setUser(null)
    setStatus('signed-out')
  }, [])

  return useMemo(() => ({ status, user, login, register, logout, setUser }), [status, user, login, register, logout])
}

export function useAuth(): AuthApi {
  const api = useContext(AuthContext)
  if (!api) throw new Error('useAuth must be used inside an AuthProvider (AppRoutes provides one)')
  return api
}
