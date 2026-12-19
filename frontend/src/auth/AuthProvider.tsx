import type { ReactNode } from 'react'
import { AuthContext, useAuthState } from './useAuth'

/** One session state for the whole app, shared by the sign-in pages and the user menu. */
export function AuthProvider({ children }: { children: ReactNode }) {
  return <AuthContext.Provider value={useAuthState()}>{children}</AuthContext.Provider>
}
