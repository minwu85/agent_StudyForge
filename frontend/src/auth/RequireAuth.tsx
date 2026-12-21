import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from './useAuth'

/**
 * Wraps every page that needs an account (0.20.2). A visitor is sent to the sign-in page and brought back to where they
 * were; while the first answer is still on its way a neutral screen shows, so the app never flashes for someone who is
 * not signed in; and if the server cannot be reached the person is told so instead of being sent to a sign-in page that
 * could not work either.
 */
export function RequireAuth() {
  const { status, refresh } = useAuth()
  const location = useLocation()

  if (status === 'loading') {
    return (
      <div role="status" className="flex min-h-screen items-center justify-center bg-stone-50 text-sm text-stone-500">
        Loading…
      </div>
    )
  }
  if (status === 'unavailable') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-stone-50 px-6 text-center">
        <h1 className="text-xl font-bold text-stone-900">Can’t reach StudyForge</h1>
        <p className="max-w-sm text-sm text-stone-600">The server did not answer. Check that the backend is running, then try again.</p>
        <button onClick={refresh} className="rounded-xl bg-leaf-600 px-4 py-2 text-sm font-semibold text-white hover:bg-leaf-700">
          Try again
        </button>
      </div>
    )
  }
  if (status === 'signed-out') {
    const here = location.pathname + location.search
    return <Navigate to={here === '/' ? '/login' : `/login?next=${encodeURIComponent(here)}`} replace />
  }
  return <Outlet />
}
