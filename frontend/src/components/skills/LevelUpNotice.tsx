import { PartyPopper } from 'lucide-react'
import { useState } from 'react'
import { Burst } from '../ui/Burst'
import { markEventsSeen } from '../../services/skillApi'
import type { SkillEvent } from '../../types/Skill'

const MOST_SHOWN = 4

/**
 * The moment a level goes up. It shows the unseen level-ups once; "Got it" tells the server they have been seen, and only
 * then do they go away, so a failed save keeps them (and says so) instead of pretending.
 */
export function LevelUpNotice({ events }: { events: SkillEvent[] }) {
  const [hidden, setHidden] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  if (hidden || events.length === 0) return null
  const shown = events.slice(0, MOST_SHOWN)
  const more = events.length - shown.length

  async function acknowledge() {
    setSaving(true)
    setFailed(false)
    try {
      await markEventsSeen()
      setHidden(true)
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-label="Level up" className="animate-rise overflow-hidden rounded-2xl border border-amber-300 bg-amber-50 p-5">
      <div className="flex items-start gap-3">
        <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
          <PartyPopper className="motion-celebrate h-5 w-5" aria-hidden="true" />
          <Burst />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-stone-900">
            {events.length === 1 ? 'You moved up a level' : 'You moved up'}
          </h2>
          <ul className="mt-1 space-y-0.5 text-sm text-stone-700">
            {shown.map((event) => (
              <li key={event.id}>
                <span className="font-medium">{event.topic}</span>: now {event.to_name}
              </li>
            ))}
            {more > 0 && <li>and {more} more</li>}
          </ul>
          {failed && (
            <p role="alert" className="mt-2 text-sm text-red-700">
              Could not save that you have seen this. Try again.
            </p>
          )}
          <button
            type="button"
            onClick={acknowledge}
            disabled={saving}
            className="mt-3 rounded-md bg-leaf-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-leaf-700 disabled:opacity-60"
          >
            Got it
          </button>
        </div>
      </div>
    </section>
  )
}
