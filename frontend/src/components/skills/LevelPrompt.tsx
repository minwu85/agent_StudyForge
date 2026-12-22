import { Compass } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { messageFrom } from '../../lib/apiError'
import { setOverallLevel, skipPlacement } from '../../services/skillApi'
import type { SkillsResponse } from '../../types/Skill'
import { LevelSelect } from './LevelSelect'

/**
 * The first-time question on Home: where would you like to start? Take the short placement quiz, choose a level yourself,
 * or skip. Skipping and choosing are both saved on the server, so the question does not come back.
 */
export function LevelPrompt({ skills, onDone }: { skills: SkillsResponse; onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [gone, setGone] = useState(false)

  const { placement, overall, topics } = skills
  const resuming = placement.run_id !== null
  // Only while nothing has been decided, and only when there is something to be tested on.
  if (gone || placement.status !== 'not_started' || overall.starting_level !== null || topics.length === 0) return null

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      setGone(true)
      onDone()
    } catch (problem) {
      setError(messageFrom(problem, 'Could not save that. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      aria-label="Choose your starting level"
      className="animate-rise rounded-2xl border border-stone-200 bg-white p-5"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-leaf-100 text-leaf-800">
          <Compass className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-stone-900">Where should we start?</h2>
          <p className="mt-1 text-sm text-stone-600">
            A short quiz of about 8 questions can find your level, or you can pick one yourself. You can change it any
            time.
          </p>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <Link
              to="/skills/placement"
              className="rounded-md bg-leaf-600 px-4 py-2 text-sm font-medium text-white hover:bg-leaf-700"
            >
              {resuming ? 'Continue the placement quiz' : 'Take the placement quiz'}
            </Link>
            <LevelSelect
              label="Or choose a level"
              value={null}
              levels={skills.levels}
              disabled={busy}
              onChange={(level) => run(() => setOverallLevel(level).then(() => skipPlacement()))}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => run(skipPlacement)}
              className="rounded-md border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-60"
            >
              Skip for now
            </button>
          </div>
          {error && (
            <p role="alert" className="mt-2 text-sm text-red-700">
              {error}
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
