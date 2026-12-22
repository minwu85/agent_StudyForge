import { useState } from 'react'
import { Link } from 'react-router-dom'
import { LevelBadge } from '../../components/skills/LevelBadge'
import { LevelSelect } from '../../components/skills/LevelSelect'
import { LevelUpNotice } from '../../components/skills/LevelUpNotice'
import { PageHeader } from '../../components/ui/PageHeader'
import { messageFrom } from '../../lib/apiError'
import { useSkills } from '../../lib/useSkills'
import { setOverallLevel, setTopicLevel, skipPlacement } from '../../services/skillApi'
import type { PlacementStatus } from '../../types/Skill'
import { TopicLevelRow } from './TopicLevelRow'

function placementText(placement: PlacementStatus): string {
  if (placement.run_id !== null) return 'You have a placement quiz in progress.'
  if (placement.status === 'completed')
    return 'You have taken the placement quiz. You can take it again if you feel your level has changed.'
  if (placement.status === 'skipped')
    return 'You chose to skip the placement quiz. You can still take it whenever you like.'
  return 'A short quiz of about 8 questions finds a starting level for you. You can skip it and choose a level yourself.'
}

export function Skills() {
  const { skills, failed, reload } = useSkills()
  // The topic whose save is running (or "overall"); one change at a time.
  const [saving, setSaving] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})

  async function save(key: string, action: () => Promise<unknown>) {
    setSaving(key)
    setErrors((now) => ({ ...now, [key]: '' }))
    try {
      await action()
      await reload()
    } catch (problem) {
      setErrors((now) => ({ ...now, [key]: messageFrom(problem, 'Could not save that level. Try again.') }))
    } finally {
      setSaving(null)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader path="/skills" title="My levels" />
      <p className="max-w-2xl text-sm text-stone-600">
        Every topic has a level from Beginner to Expert. It goes up by itself as you answer well, and it never goes down
        unless you say so.
      </p>

      {!skills && failed && (
        <p role="alert" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Could not load your levels. Is the backend running?{' '}
          <button type="button" onClick={reload} className="font-medium underline">
            Try again
          </button>
        </p>
      )}
      {!skills && !failed && <p className="text-sm text-stone-500">Loading your levels…</p>}

      {skills && (
        <>
          <LevelUpNotice events={skills.events} />

          <section aria-label="Your starting level" className="rounded-2xl border border-stone-200 bg-white p-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-stone-700">Overall</h2>
                <div className="mt-2">
                  {skills.overall.level !== null && skills.overall.name ? (
                    <LevelBadge level={skills.overall.level} name={skills.overall.name} />
                  ) : (
                    <p className="text-sm text-stone-500">No level yet.</p>
                  )}
                </div>
                <p className="mt-2 max-w-md text-xs text-stone-500">
                  The starting level is used for topics you have not practised yet.
                </p>
              </div>
              <LevelSelect
                label="Starting level"
                value={skills.overall.starting_level}
                levels={skills.levels}
                disabled={saving !== null}
                onChange={(level) => save('overall', () => setOverallLevel(level))}
              />
            </div>
            {errors.overall && (
              <p role="alert" className="mt-2 text-sm text-red-700">
                {errors.overall}
              </p>
            )}
          </section>

          <section aria-label="Placement quiz" className="rounded-2xl border border-stone-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-stone-700">Placement quiz</h2>
            <p className="mt-1 text-sm text-stone-600">{placementText(skills.placement)}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link
                to="/skills/placement"
                className="rounded-md bg-leaf-600 px-4 py-2 text-sm font-medium text-white hover:bg-leaf-700"
              >
                {skills.placement.run_id !== null
                  ? 'Continue the placement quiz'
                  : skills.placement.status === 'completed'
                    ? 'Take it again'
                    : 'Take the placement quiz'}
              </Link>
              {skills.placement.status === 'not_started' && skills.placement.run_id === null && (
                <button
                  type="button"
                  disabled={saving !== null}
                  onClick={() => save('placement', skipPlacement)}
                  className="rounded-md border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-60"
                >
                  Skip it
                </button>
              )}
            </div>
            {errors.placement && (
              <p role="alert" className="mt-2 text-sm text-red-700">
                {errors.placement}
              </p>
            )}
          </section>

          <section aria-label="Levels by topic">
            <h2 className="mb-3 text-sm font-semibold text-stone-700">By topic</h2>
            {skills.topics.length === 0 ? (
              <p className="rounded-xl border border-stone-200 bg-white p-5 text-sm text-stone-600">
                There are no topics yet. Upload a document in{' '}
                <Link to="/documents" className="font-medium text-leaf-700 underline">
                  Documents
                </Link>{' '}
                to get questions, and your levels will appear here.
              </p>
            ) : (
              <ul className="space-y-3">
                {skills.topics.map((topic) => (
                  <TopicLevelRow
                    key={topic.topic}
                    topic={topic}
                    levels={skills.levels}
                    busy={saving !== null}
                    error={errors[topic.topic] || null}
                    onChoose={(name, level) => save(name, () => setTopicLevel(name, level))}
                  />
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}
