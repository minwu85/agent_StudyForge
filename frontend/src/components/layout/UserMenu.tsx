import { LogOut, UserRound, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/useAuth'
import { ACCENTS, type Accent } from '../ui/accents'

const KNOWN: Accent[] = ['leaf', 'sky', 'violet', 'rose', 'amber', 'teal', 'stone']
const accentOf = (colour: string): Accent => (KNOWN.includes(colour as Accent) ? (colour as Accent) : 'leaf')

/** Top-bar account control: "Sign in" for a visitor; for a signed-in user, their initial and a small menu. */
export function UserMenu() {
  const { status, user, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const wrapper = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (wrapper.current && !wrapper.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        button.current?.focus()
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (status === 'loading') return <span aria-hidden="true" className="h-9 w-9 rounded-full bg-stone-100" />

  if (status === 'signed-out' || !user) {
    return (
      <Link
        to="/login"
        className="rounded-lg bg-leaf-600 px-3.5 py-1.5 text-sm font-semibold text-white transition hover:bg-leaf-700"
      >
        Sign in
      </Link>
    )
  }

  const signOut = async () => {
    setError(null)
    try {
      await logout()
      setOpen(false)
    } catch {
      setError('Could not sign out. Try again.')
    }
  }

  return (
    <div
      ref={wrapper}
      className="relative"
      // Focus going elsewhere closes the menu, so it is never left open under the search box. A click on the menu's
      // own plain text moves focus nowhere (no related target) and keeps it.
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
    >
      <button
        ref={button}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${user.display_name}`}
        className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold ${ACCENTS[accentOf(user.avatar_colour)].chip}`}
      >
        {user.display_name.trim().charAt(0).toUpperCase()}
      </button>
      {open && (
        <div
          role="menu"
          aria-label="Account"
          className="motion-pop origin-top-right absolute right-0 z-30 mt-2 w-64 rounded-xl border border-stone-200 bg-white p-2 shadow-(--shadow-card)"
        >
          <div className="px-3 py-2">
            <p className="truncate text-sm font-semibold text-stone-900">{user.display_name}</p>
            <p className="truncate text-xs text-stone-500">{user.email}</p>
          </div>
          <Link
            to="/profile"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-stone-700 hover:bg-stone-100"
          >
            <UserRound className="h-4 w-4" aria-hidden="true" /> Profile
          </Link>
          {user.role === 'admin' && (
            <Link
              to="/admin/users"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-stone-700 hover:bg-stone-100"
            >
              <Users className="h-4 w-4" aria-hidden="true" /> Manage accounts
            </Link>
          )}
          <button
            role="menuitem"
            onClick={signOut}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-stone-700 hover:bg-stone-100"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" /> Sign out
          </button>
          {error && (
            <p role="alert" className="px-3 py-1 text-xs text-red-700">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
