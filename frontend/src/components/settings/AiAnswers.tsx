import { useEffect, useState } from 'react'
import { messageFrom } from '../../lib/apiError'
import { getAiStatus, setAiEnabled } from '../../services/aiApi'
import type { AiStatus } from '../../types/Ai'
import { LoadError } from '../ui/LoadError'

/** The person's own switch for AI answers, with what turning it on sends away said before they do. */
export function AiAnswers() {
  const [status, setStatus] = useState<AiStatus | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    getAiStatus()
      .then(setStatus)
      .catch((cause) => setError(messageFrom(cause, 'Could not check AI answers. Is the backend running?')))
  }, [attempt])

  const retry = () => {
    setError(null)
    setAttempt((n) => n + 1)
  }

  async function change(enabled: boolean) {
    setSaving(true)
    setError(null)
    try {
      setStatus(await setAiEnabled(enabled))
    } catch (cause) {
      setError(messageFrom(cause, 'Could not save that. Nothing was changed.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-label="AI answers" className="rounded-xl border border-stone-200 bg-white p-5">
      <h2 className="text-sm font-semibold text-stone-700">AI answers</h2>

      {!status && !error && <p className="mt-1 text-xs text-stone-500">Checking…</p>}

      {status && !status.available && (
        <p className="mt-1 text-xs text-stone-500">
          Not set up on this server, so Study shows the closest passage from your material and nothing is sent anywhere.
          The server's owner can set it up (see docs/backend.md).
          {status.enabled && ' It is still on for your account: if the owner sets it up, your passages will be sent.'}
        </p>
      )}

      {status?.available && (
        <p className="mt-1 text-xs text-stone-500">
          When this is on, your question, passages from your documents and your skill level are sent to {status.provider}{' '}
          to write answers, tutor explanations and practice questions (model {status.model}). The calls are billed to the
          server owner. Leave it off for documents you are not allowed to share.
        </p>
      )}

      {status && (status.available || status.enabled) && (
        <label className="mt-3 flex cursor-pointer items-center gap-3 text-sm font-medium text-stone-900">
          <input
            type="checkbox"
            checked={status.enabled}
            disabled={saving}
            onChange={(e) => change(e.target.checked)}
            className="h-4 w-4 accent-leaf-600"
          />
          Use AI for my answers and practice questions
        </label>
      )}

      {status?.available && (
        <p className="mt-2 text-xs text-stone-500">
          {status.used_today} of {status.daily_limit} used today. The count starts again at midnight UTC.
        </p>
      )}

      {error && !status && (
        <LoadError onRetry={retry} className="mt-2">
          {error}
        </LoadError>
      )}
      {error && status && (
        <p role="alert" className="mt-2 text-xs text-red-700">
          {error}
        </p>
      )}
    </section>
  )
}
