import { useEffect, useRef, useState } from 'react'
import { getMessageSettings, setMessageWanted } from '../../services/messageApi'
import type { MessageKind, MessageSettings } from '../../types/Message'
import { LoadError } from '../ui/LoadError'

const CHOICES: { kind: MessageKind; label: string }[] = [
  { kind: 'goal', label: 'When I reach my daily goal' },
  { kind: 'mistakes', label: 'When mistakes are waiting' },
  { kind: 'level', label: 'When I move up a level' },
]

/** Which messages the person wants. Each tick is saved by itself; the box stays usable (and focused) while it saves. */
export function MessageChoices() {
  const [settings, setSettings] = useState<MessageSettings | null>(null)
  const [error, setError] = useState<string | null>(null)
  const saving = useRef(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    getMessageSettings()
      .then(setSettings)
      .catch(() => setError('Could not load your message choices.'))
  }, [attempt])

  const retry = () => {
    setError(null)
    setAttempt((n) => n + 1)
  }

  async function change(kind: MessageKind, wanted: boolean) {
    if (!settings || saving.current) return // one at a time, so answers cannot arrive out of order
    saving.current = true
    setError(null)
    setSettings({ ...settings, [kind]: wanted })
    try {
      setSettings(await setMessageWanted(kind, wanted))
    } catch {
      setSettings(settings)
      setError('Could not save that. Nothing was changed.')
    } finally {
      saving.current = false
    }
  }

  return (
    <fieldset className="rounded-xl border border-stone-200 bg-white p-5">
      <legend className="px-1 text-sm font-semibold text-stone-700">Messages</legend>
      <p className="text-xs text-stone-500">What the bell tells you about. Turning one off leaves the messages you have.</p>

      {!settings && !error && <p className="mt-2 text-xs text-stone-500">Checking…</p>}

      {settings && (
        <div className="mt-2 space-y-1">
          {CHOICES.map(({ kind, label }) => (
            <label key={kind} className="flex cursor-pointer items-center gap-3 rounded-lg p-2 text-sm text-stone-900 hover:bg-stone-50">
              <input
                type="checkbox"
                checked={settings[kind]}
                onChange={(e) => change(kind, e.target.checked)}
                className="h-4 w-4 accent-leaf-600"
              />
              {label}
            </label>
          ))}
        </div>
      )}

      {error && !settings && (
        <LoadError onRetry={retry} className="mt-2">
          {error}
        </LoadError>
      )}
      {error && settings && (
        <p role="alert" className="mt-2 text-xs text-red-700">
          {error}
        </p>
      )}
    </fieldset>
  )
}
