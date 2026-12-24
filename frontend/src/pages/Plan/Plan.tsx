import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../components/ui/PageHeader'
import { dueText } from '../../lib/planText'
import { getPlan } from '../../services/planApi'
import type { PlanResponse, PlanTask } from '../../types/Plan'

function detail(task: PlanTask): string | null {
  if (!task.level_name) return null
  return task.difficulty ? `${task.level_name} level · ${task.difficulty} questions` : `${task.level_name} level`
}

export function Plan() {
  const [plan, setPlan] = useState<PlanResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    getPlan()
      .then(setPlan)
      .catch(() => setError('Could not load your study plan. Is the backend running?'))
  }, [])

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <PageHeader path="/plan" title="Study plan" />
        <p className="text-sm text-stone-600">
          Worked out from your finished quizzes, levels and mistakes. A topic you pass comes back later each time, and one
          you miss comes back the next day. Days are counted in UTC.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {error}
        </p>
      )}
      {!plan && !error && <p className="text-sm text-stone-500">Working out your plan…</p>}

      {plan && (
        <>
          {!plan.has_level && (
            <p className="rounded-md border border-leaf-200 bg-leaf-50 px-3 py-2 text-sm text-stone-700">
              The plan does not know your level yet.{' '}
              <Link to="/skills" className="font-semibold text-leaf-700 underline">
                Find or choose your level
              </Link>
              .
            </p>
          )}

          <section aria-label="To do today">
            <h2 className="mb-3 text-sm font-semibold text-stone-700">To do today</h2>
            {plan.tasks.length === 0 ? (
              <p className="rounded-2xl border border-stone-200 bg-white p-5 text-sm text-stone-600">
                Nothing is due today. Come back when a topic is, or pick anything you like on the{' '}
                <Link to="/topics" className="font-semibold text-leaf-700 underline">
                  Topics page
                </Link>
                .
              </p>
            ) : (
              <ol className="space-y-3">
                {plan.tasks.map((task, index) => (
                  <li
                    key={task.link}
                    style={{ animationDelay: `${index * 60}ms` }}
                    className="animate-rise flex items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4"
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-stone-900">{task.title}</span>
                      <span className="mt-0.5 block text-sm text-stone-600">{task.reason}</span>
                      {detail(task) && <span className="mt-1 block text-xs text-stone-500">{detail(task)}</span>}
                    </span>
                    <Link
                      to={task.link}
                      aria-label={`Start: ${task.title}`}
                      className="lift inline-flex shrink-0 items-center gap-1 rounded-xl bg-leaf-700 px-4 py-2 text-sm font-semibold text-white hover:bg-leaf-800"
                    >
                      Start <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {plan.done_today.length > 0 && (
            <section aria-label="Practised today">
              <h2 className="mb-3 text-sm font-semibold text-stone-700">Practised today</h2>
              <ul className="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-white px-4">
                {plan.done_today.map((done) => (
                  <li key={done.topic} className="flex items-center gap-2 py-3 text-sm">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                    <span className="min-w-0 flex-1 font-medium text-stone-800">{done.topic}</span>
                    <span className="shrink-0 text-stone-600">
                      {done.correct} of {done.answered} right
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {plan.upcoming.length > 0 && (
            <section aria-label="Coming up">
              <h2 className="mb-3 text-sm font-semibold text-stone-700">Coming up</h2>
              <ul className="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-white px-4">
                {plan.upcoming.map((topic) => (
                  <li key={topic.topic} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <span className="min-w-0">
                      <span className="block font-medium text-stone-800">{topic.topic}</span>
                      <span className="block text-xs text-stone-500">
                        Last score {topic.score_percentage}%{topic.level_name && ` · ${topic.level_name} level`}
                      </span>
                    </span>
                    <span className="shrink-0 text-stone-600">{dueText(topic.due_in_days)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}
