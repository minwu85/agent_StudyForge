import { UserRound } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { isRepeatClick } from '../../lib/clicks'
import { useAuth } from '../../auth/useAuth'
import { AuthField, PasswordField } from '../../components/auth/AuthField'
import { ACCENTS, type Accent } from '../../components/ui/accents'
import { PageHeader } from '../../components/ui/PageHeader'
import { MIN_PASSWORD } from '../../lib/auth'
import { messageFrom } from '../../lib/apiError'
import { formatDate } from '../../lib/format'
import { changePassword, logoutAll, updateProfile } from '../../services/authApi'
import type { User } from '../../types/Auth'

const COLOURS: { value: Accent; label: string }[] = [
  { value: 'leaf', label: 'Green' },
  { value: 'sky', label: 'Blue' },
  { value: 'violet', label: 'Purple' },
  { value: 'rose', label: 'Pink' },
  { value: 'amber', label: 'Yellow' },
  { value: 'teal', label: 'Teal' },
  { value: 'stone', label: 'Grey' },
]

const CARD = 'rounded-2xl border border-stone-200 bg-white p-6'
const PRIMARY =
  'rounded-xl bg-leaf-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-leaf-700 disabled:opacity-50'
const FAILED = 'could not reach the server'

function Message({ kind, children }: { kind: 'ok' | 'error'; children: string }) {
  return kind === 'ok' ? (
    <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
      {children}
    </p>
  ) : (
    <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
      {children}
    </p>
  )
}

function Details({ user }: { user: User }) {
  const { setUser } = useAuth()
  const [name, setName] = useState(user.display_name)
  const [colour, setColour] = useState(user.avatar_colour)
  const [result, setResult] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const unchanged = name === user.display_name && colour === user.avatar_colour

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setResult({ kind: 'error', text: 'Enter your name.' })
    setBusy(true)
    setResult(null)
    try {
      const saved = await updateProfile({ display_name: name, avatar_colour: colour })
      setUser(saved)
      setName(saved.display_name)
      setResult({ kind: 'ok', text: 'Saved.' })
    } catch (problem) {
      setResult({ kind: 'error', text: messageFrom(problem, `Could not save: ${FAILED}.`) })
    }
    setBusy(false)
  }

  return (
    <section aria-labelledby="details-heading" className={CARD}>
      <h2 id="details-heading" className="text-base font-semibold text-stone-900">
        Your details
      </h2>
      <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-stone-500">Email</dt>
          <dd className="font-medium text-stone-800">{user.email}</dd>
        </div>
        <div>
          <dt className="text-stone-500">Member since</dt>
          <dd className="font-medium text-stone-800">{formatDate(user.created_at)}</dd>
        </div>
      </dl>
      <form onSubmit={save} noValidate className="mt-5 space-y-4">
        <AuthField label="Your name" value={name} onChange={setName} autoComplete="name" />
        <div role="radiogroup" aria-label="Avatar colour">
          <p className="mb-1.5 text-sm font-medium text-stone-800">Avatar colour</p>
          <div className="flex flex-wrap gap-2">
            {COLOURS.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={colour === value}
                aria-label={label}
                onClick={() => setColour(value)}
                className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold ring-offset-2 ${ACCENTS[value].chip} ${
                  colour === value ? 'ring-2 ring-stone-700' : ''
                }`}
              >
                {(name.trim().charAt(0) || '?').toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        {result && <Message kind={result.kind}>{result.text}</Message>}
        <button type="submit" disabled={busy || unchanged} className={PRIMARY}>
          {busy ? 'Saving…' : 'Save changes'}
        </button>
      </form>
    </section>
  )
}

function Password() {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [result, setResult] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!current) return setResult({ kind: 'error', text: 'Enter your current password.' })
    if (next.length < MIN_PASSWORD) return setResult({ kind: 'error', text: `Use at least ${MIN_PASSWORD} characters for the new password.` })
    if (next !== again) return setResult({ kind: 'error', text: 'The two new passwords do not match.' })
    setBusy(true)
    setResult(null)
    try {
      await changePassword(current, next)
      setCurrent('')
      setNext('')
      setAgain('')
      setResult({ kind: 'ok', text: 'Password changed. Your other devices were signed out.' })
    } catch (problem) {
      setResult({ kind: 'error', text: messageFrom(problem, `Could not change the password: ${FAILED}.`) })
    }
    setBusy(false)
  }

  return (
    <section aria-labelledby="password-heading" className={CARD}>
      <h2 id="password-heading" className="text-base font-semibold text-stone-900">
        Password
      </h2>
      <form onSubmit={submit} noValidate className="mt-4 space-y-4">
        <PasswordField label="Current password" value={current} onChange={setCurrent} autoComplete="current-password" />
        <PasswordField
          label="New password"
          value={next}
          onChange={setNext}
          autoComplete="new-password"
          hint={`At least ${MIN_PASSWORD} characters. Changing it signs you out on your other devices.`}
        />
        <PasswordField label="Repeat new password" value={again} onChange={setAgain} autoComplete="new-password" />
        {result && <Message kind={result.kind}>{result.text}</Message>}
        <button type="submit" disabled={busy} className={PRIMARY}>
          {busy ? 'Changing…' : 'Change password'}
        </button>
      </form>
    </section>
  )
}

function Sessions() {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const [asking, setAsking] = useState(false)
  const [kept, setKept] = useState(false) // cancelled: focus goes back to the button that asked
  const [ending, setEnding] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const confirm = async () => {
    setEnding(true)
    setError(null)
    try {
      await logoutAll()
      await logout() // clears this browser's state; the server already ended the session, which it accepts
      navigate('/login', { replace: true })
    } catch (problem) {
      setError(messageFrom(problem, `Could not sign out: ${FAILED}.`))
      setEnding(false)
    }
  }

  return (
    <section aria-labelledby="sessions-heading" className={CARD}>
      <h2 id="sessions-heading" className="text-base font-semibold text-stone-900">
        Where you are signed in
      </h2>
      <p className="mt-1 text-sm text-stone-600">
        Lost a device or used a shared computer? End every session, this one included, and sign in again.
      </p>
      {asking ? (
        <div className="mt-4 space-y-3">
          <p className="text-sm font-medium text-stone-800">This signs you out on every device, including this one.</p>
          {error && <Message kind="error">{error}</Message>}
          <div className="flex gap-2">
            <button
              onClick={(e) => !isRepeatClick(e) && void confirm()}
              disabled={ending}
              className="rounded-xl bg-red-800 px-4 py-2 text-sm font-semibold text-white hover:bg-red-900 disabled:opacity-50"
            >
              Yes, sign out everywhere
            </button>
            <button
              autoFocus
              onClick={(e) => {
                if (isRepeatClick(e)) return
                setAsking(false)
                setKept(true)
                setError(null)
              }}
              className="rounded-xl border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          autoFocus={kept}
          onClick={() => setAsking(true)}
          className="mt-4 rounded-xl border border-stone-300 px-4 py-2 text-sm font-medium text-stone-800 hover:bg-stone-100"
        >
          Sign out everywhere
        </button>
      )}
    </section>
  )
}

export function Profile() {
  const { status, user } = useAuth()
  const header = <PageHeader path="/profile" title="Profile" icon={UserRound} accent="stone" className="mb-6" />

  if (status === 'loading') {
    return (
      <div className="max-w-2xl">
        {header}
        <p className="text-sm text-stone-500">Loading…</p>
      </div>
    )
  }
  if (!user) {
    return (
      <div className="max-w-2xl">
        {header}
        <p className="text-sm text-stone-600">
          You are not signed in.{' '}
          <Link to="/login?next=/profile" className="font-medium text-leaf-700 underline">
            Sign in
          </Link>{' '}
          to manage your account.
        </p>
      </div>
    )
  }
  return (
    <div className="max-w-2xl space-y-6">
      {header}
      <Details user={user} />
      <Password />
      <Sessions />
    </div>
  )
}
