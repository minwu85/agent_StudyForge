import { Minus, Plus, Target } from 'lucide-react'
import { useState } from 'react'
import { clampGoal, MAX_GOAL, MIN_GOAL, readGoal, writeGoal } from '../../lib/dailyGoal'

const RADIUS = 30
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/** A small ring showing today's finished quizzes against a goal the student sets (kept in this browser). */
export function DailyGoal({ done }: { done: number }) {
  const [goal, setGoal] = useState(readGoal)
  const reached = done >= goal
  const fraction = Math.min(1, done / goal)

  const change = (delta: number) => {
    const next = clampGoal(goal + delta)
    setGoal(next)
    writeGoal(next)
  }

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
            disabled={goal <= MIN_GOAL}
            aria-label="Lower daily goal"
            className="flex h-7 w-7 items-center justify-center rounded border border-stone-300 text-stone-600 hover:bg-stone-50 disabled:opacity-40"
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            onClick={() => change(1)}
            disabled={goal >= MAX_GOAL}
            aria-label="Raise daily goal"
            className="flex h-7 w-7 items-center justify-center rounded border border-stone-300 text-stone-600 hover:bg-stone-50 disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  )
}
