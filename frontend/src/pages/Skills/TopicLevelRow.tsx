import { useState } from 'react'
import { LevelBadge } from '../../components/skills/LevelBadge'
import { LevelSelect } from '../../components/skills/LevelSelect'
import { TOP_LEVEL } from '../../components/skills/levels'
import type { LevelInfo, TopicSkill } from '../../types/Skill'

interface TopicLevelRowProps {
  topic: TopicSkill
  levels: LevelInfo[]
  /** True while any level is being saved: one change at a time. */
  busy: boolean
  error: string | null
  onChoose: (topic: string, level: number) => void
}

function answersText(topic: TopicSkill): string {
  if (!topic.rated) return 'Not rated yet. Answer questions in a quiz, or choose a level.'
  const how =
    topic.source === 'manual'
      ? 'chosen by you'
      : topic.source === 'placement'
        ? 'from the placement quiz'
        : 'from your answers'
  return `${topic.answers} ${topic.answers === 1 ? 'answer' : 'answers'}, ${how}`
}

export function TopicLevelRow({ topic, levels, busy, error, onChoose }: TopicLevelRowProps) {
  const [keepSuggestion, setKeepSuggestion] = useState(false)
  const percent = Math.round(Math.min(1, Math.max(0, topic.progress)) * 100)
  const atTop = topic.level >= TOP_LEVEL
  const suggested = !keepSuggestion && topic.suggested_level !== null ? topic : null

  return (
    <li className="rounded-xl border border-stone-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold text-stone-900">{topic.topic}</h3>
          <p className="mt-0.5 text-xs text-stone-500">{answersText(topic)}</p>
        </div>
        <div className="flex max-w-full flex-wrap items-end gap-3">
          <LevelBadge level={topic.level} name={topic.level_name} />
          <LevelSelect
            label={`Level for ${topic.topic}`}
            value={topic.level}
            levels={levels}
            disabled={busy}
            onChange={(level) => onChoose(topic.topic, level)}
          />
        </div>
      </div>

      <div className="mt-3">
        {atTop ? (
          <p className="text-xs text-stone-500">Top level reached.</p>
        ) : (
          <>
            <div
              role="progressbar"
              aria-label={`Progress to the next level for ${topic.topic}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              className="h-2 overflow-hidden rounded-full bg-stone-100"
            >
              <div
                style={{ width: `${percent}%` }}
                className="h-full rounded-full bg-leaf-600 transition-[width] duration-500"
              />
            </div>
            <p className="mt-1 text-xs text-stone-500">{percent}% of the way to the next level</p>
          </>
        )}
      </div>

      {suggested && suggested.suggested_level !== null && (
        <div role="status" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-stone-700">
          <p>
            Your recent answers fit <span className="font-semibold">{suggested.suggested_name}</span> better than{' '}
            {suggested.level_name}. Nothing changes unless you say so.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => onChoose(suggested.topic, suggested.suggested_level as number)}
              className="rounded-md bg-leaf-600 px-3 py-1 text-xs font-medium text-white hover:bg-leaf-700 disabled:opacity-60"
            >
              Move to {suggested.suggested_name}
            </button>
            <button
              type="button"
              onClick={() => setKeepSuggestion(true)}
              className="rounded-md border border-stone-300 px-3 py-1 text-xs font-medium text-stone-700 hover:bg-white"
            >
              Keep {suggested.level_name}
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </li>
  )
}
