import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { setUnauthorizedHandler } from '../services/api'
import { statusOf } from '../lib/apiError'
import * as authApi from '../services/authApi'
import type { RegisterInput, User } from '../types/Auth'

export type AuthStatus = 'loading' | 'signed-in' | 'signed-out' | 'unavailable'

export interface AuthApi {
  status: AuthStatus
  user: User | null
  /** Each of these changes the state only after the server has said yes; a refusal is thrown to the caller. */
  login: (email: string, password: string) => Promise<void>
  register: (input: RegisterInput) => Promise<void>
  logout: () => Promise<void>
  /** For the profile page, after the user changed their own details. */
  setUser: (user: User) => void
  /** Ask the server again who is signed in (the "try again" button when it could not be reached). */
  refresh: () => void
}

export const AuthContext = createContext<AuthApi | null>(null)

export function useAuthState(): AuthApi {
  const [user, setUser] = useState<User | null>(null)
  const [status, setStatus] = useState<AuthStatus>('loading')

  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    authApi
      .getMe()
      .then((me) => {
        if (cancelled) return
        setUser(me)
        setStatus('signed-in')
      })
      .catch((error) => {
        if (cancelled) return
        // 401 is the normal "nobody is signed in". No answer at all, or a server error, is a different thing: the
        // person is not necessarily signed out, so say the server could not be reached rather than asking them to sign in.
        const code = statusOf(error)
        setStatus(code === 401 ? 'signed-out' : 'unavailable')
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  const refresh = useCallback(() => {
    setStatus('loading')
    setAttempt((n) => n + 1)
  }, [])

  // Any page whose request is answered 401 (the session ended in another tab, or after 14 days) signs the app out;
  // RequireAuth then sends the person to the sign-in page.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null)
      setStatus('signed-out')
    })
    return () => setUnauthorizedHandler(null)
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

  return useMemo(
    () => ({ status, user, login, register, logout, setUser, refresh }),
    [status, user, login, register, logout, refresh],
  )
}

export function useAuth(): AuthApi {
  const api = useContext(AuthContext)
  if (!api) throw new Error('useAuth must be used inside an AuthProvider (AppRoutes provides one)')
  return api
}
