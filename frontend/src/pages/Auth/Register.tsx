import { useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../auth/useAuth'
import { AuthField, PasswordField } from '../../components/auth/AuthField'
import { AuthShell } from '../../components/auth/AuthShell'
import { messageFrom } from '../../lib/apiError'
import { looksLikeEmail, MAX_PASSWORD, MIN_PASSWORD, safeNext } from '../../lib/auth'

export function Register() {
  const { status, register } = useAuth()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (status === 'signed-in') return <Navigate to={next} replace />

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError('Enter your name.')
    if (!looksLikeEmail(email)) return setError('Enter a valid email address.')
    if (password.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters for the password.`)
    if (password.length > MAX_PASSWORD) return setError(`Use at most ${MAX_PASSWORD} characters for the password.`)
    setError(null)
    setBusy(true)
    try {
      await register({ email, display_name: name, password })
    } catch (problem) {
      setError(messageFrom(problem, 'Could not reach the server. Is the backend running?'))
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="It takes a few seconds. Your quizzes and progress will be yours."
      footer={
        <>
          Already have an account?{' '}
          <Link to={`/login${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-medium text-leaf-700 underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        <AuthField label="Your name" value={name} onChange={setName} autoComplete="name" />
        <AuthField label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" />
        <PasswordField
          label="Password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          hint={`At least ${MIN_PASSWORD} characters. A few words in a row make a good one.`}
        />
        {error && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-xl bg-leaf-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-leaf-700 disabled:opacity-60"
        >
          {busy ? 'Creating your account…' : 'Create account'}
        </button>
      </form>
    </AuthShell>
  )
}
