import { Minus, Plus, Target } from 'lucide-react'
import { MAX_GOAL, MIN_GOAL } from '../../lib/dailyGoal'
import type { DailyGoalState } from '../../lib/useDailyGoal'

const RADIUS = 30
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/** A small ring showing today's finished quizzes against a goal the student sets (kept on their account). */
export function DailyGoal({ done, daily }: { done: number; daily: DailyGoalState & { goal: number } }) {
  const { goal, unavailable, saveFailed } = daily
  const reached = done >= goal
  const fraction = Math.min(1, done / goal)
  const change = (delta: number) => daily.change(goal + delta)

  return (
    <section aria-label="Daily goal" className="rounded-xl border border-stone-200 bg-white p-5">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-stone-700">
        <Target className="h-4 w-4 text-leaf-600" aria-hidden="true" /> Today&apos;s goal
      </h2>
      <div className="flex items-center gap-4">
        <div className="relative h-[72px] w-[72px] shrink-0">
          <svg viewBox="0 0 72 72" className="h-full w-full -rotate-90" aria-hidden="true">
            <circle cx="36" cy="36" r={RADIUS} fill="none" strokeWidth="7" className="stroke-stone-100" />
            <circle
              data-testid="goal-ring"
              cx="36"
              cy="36"
              r={RADIUS}
              fill="none"
              strokeWidth="7"
              strokeLinecap="round"
              className={`motion-ring ${reached ? 'stroke-emerald-600' : 'stroke-leaf-500'}`}
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-sm font-bold text-stone-900">
            {done}/{goal}
          </span>
        </div>
        <p className="min-w-0 text-sm text-stone-700">
          {reached
            ? 'Goal reached. Well done.'
            : `${goal - done} more ${goal - done === 1 ? 'quiz' : 'quizzes'} to go today.`}
        </p>
      </div>
      <div className="mt-4 flex items-center justify-between gap-2 border-t border-stone-100 pt-3">
        <span className="text-xs text-stone-500">
          Goal: {goal} {goal === 1 ? 'quiz' : 'quizzes'} a day
        </span>
        <div className="flex items-center gap-2">
          <button
            onClick={() => change(-1)}
            disabled={unavailable || goal <= MIN_GOAL}
            aria-label="Lower daily goal"
            className="flex h-7 w-7 items-center justify-center rounded border border-stone-300 text-stone-600 hover:bg-stone-50 disabled:opacity-40"
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            onClick={() => change(1)}
            disabled={unavailable || goal >= MAX_GOAL}
            aria-label="Raise daily goal"
            className="flex h-7 w-7 items-center justify-center rounded border border-stone-300 text-stone-600 hover:bg-stone-50 disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
      {unavailable && <p className="mt-2 text-xs text-stone-500">Your goal could not be loaded, so it cannot be changed now.</p>}
      {saveFailed && (
        <p role="alert" className="mt-2 text-xs text-red-700">
          Could not save your goal. It is unchanged.
        </p>
      )}
    </section>
  )
}
