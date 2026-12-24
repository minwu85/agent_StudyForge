import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { dueText } from '../../lib/planText'
import type { PlanResponse } from '../../types/Plan'

/** How many tasks Home shows; the plan page shows them all. */
const SHOWN = 3

/** Today's plan inside Home's welcome banner: the first task with a button, the next ones as links. */
export function TodayBox({ plan }: { plan: PlanResponse }) {
  const [first, ...rest] = plan.tasks.slice(0, SHOWN)
  const next = plan.upcoming[0]

  return (
    <div
      role="group"
      aria-label="Today"
      className="animate-rise mt-6 max-w-xl rounded-2xl border border-white/20 bg-white/10 p-5 backdrop-blur-sm"
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-white [--on:emerald-700]">Today</p>
      {first ? (
        <>
          <p className="mt-1 text-lg font-semibold text-white [--on:emerald-700]">{first.title}</p>
          <p className="mt-1 text-sm text-white [--on:emerald-700]">{first.reason}</p>
          <Link
            to={first.link}
            aria-label={`Start: ${first.title}`}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-amber-300 px-5 py-2.5 text-sm font-semibold text-amber-950 shadow-sm transition hover:bg-amber-200"
          >
            Start <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          {rest.length > 0 && (
            <ul className="mt-4 space-y-1 border-t border-white/20 pt-3">
              {rest.map((task) => (
                <li key={task.link}>
                  <Link
                    to={task.link}
                    className="flex items-center justify-between gap-2 rounded-md py-1 text-sm font-medium text-white hover:underline [--on:emerald-700]"
                  >
                    <span className="min-w-0 truncate">Then: {task.title}</span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <p className="mt-1 text-sm text-white [--on:emerald-700]">
          Nothing is due today.
          {next && ` Next: ${next.topic}, ${dueText(next.due_in_days).toLowerCase()}.`}
        </p>
      )}
      <Link to="/plan" className="mt-3 block w-fit text-sm font-semibold text-white underline [--on:emerald-700]">
        See the whole plan
      </Link>
    </div>
  )
}
