import {
  ArrowRight,
  Award,
  BarChart3,
  Bot,
  CalendarCheck,
  ClipboardList,
  Code,
  Database,
  FileText,
  Flame,
  GraduationCap,
  History,
  Layers,
  NotebookPen,
  Percent,
  Sparkles,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { LeafDecoration } from '../../components/common/LeafDecoration'
import { ScoreBadge } from '../../components/common/ScoreBadge'
import { ActivityStrip } from '../../components/dashboard/ActivityStrip'
import { DailyGoal } from '../../components/dashboard/DailyGoal'
import { StatTile } from '../../components/dashboard/StatTile'
import { formatDate, greeting } from '../../lib/format'
import { getDashboard } from '../../services/dashboardApi'
import type { DashboardResponse } from '../../types/Dashboard'

const QUICK_LINKS = [
  { to: '/assistant', icon: Bot, title: 'Assistant', description: 'Ask in plain words; the right agent handles it.' },
  { to: '/documents', icon: FileText, title: 'Documents', description: 'Upload lecture PDFs and search them.' },
  { to: '/study', icon: Sparkles, title: 'Study', description: 'Ask a question, get grounded material.' },
  { to: '/tutor', icon: GraduationCap, title: 'Tutor', description: 'Adaptive, passage-by-passage practice.' },
  { to: '/topics', icon: Layers, title: 'Topics', description: 'What each topic covers, and a quiz on any of them.' },
  { to: '/quiz/setup', icon: ClipboardList, title: 'Quiz', description: 'A timed exam by week, topic or difficulty.' },
  { to: '/coding', icon: Code, title: 'Coding', description: 'Write Python and get it tested.' },
  { to: '/mistakes', icon: NotebookPen, title: 'Mistakes', description: 'Questions you got wrong, and a quiz to fix them.' },
  { to: '/history', icon: History, title: 'History', description: 'Every quiz you have taken, to review or retake.' },
  { to: '/progress', icon: BarChart3, title: 'Progress', description: 'Scores over time and weak topics.' },
]

function streakHint(days: number): string {
  if (days === 0) return 'Finish a quiz today to start one'
  if (days === 1) return 'Keep it going tomorrow'
  return 'days in a row'
}

export function Home() {
  const [data, setData] = useState<DashboardResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    getDashboard()
      .then(setData)
      .catch(() => setError('Could not load your dashboard. Is the backend running? The pages below still work once it is.'))
  }, [])

  return (
    <div className="space-y-8">
      <div className="relative overflow-hidden rounded-2xl border border-leaf-100 bg-white">
        <LeafDecoration corner="bottom-left" className="absolute -left-6 -bottom-10 w-56 h-56" />
        <LeafDecoration corner="top-right" className="absolute -right-6 -top-10 w-56 h-56" />

        <div className="relative px-6 py-10 md:px-10">
          <p className="text-sm font-medium text-leaf-700">{greeting(new Date().getHours())}</p>
          <h1 className="mt-1 text-3xl font-bold text-stone-900">Welcome to StudyForge</h1>

          {data ? (
            <div className="mt-6 max-w-xl rounded-xl border border-leaf-200 bg-leaf-50/90 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-leaf-700">Your next step</p>
              <p className="mt-1 font-semibold text-stone-900">{data.next_step.title}</p>
              <p className="mt-1 text-sm text-stone-600">{data.next_step.description}</p>
              <Link
                to={data.next_step.link}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-leaf-600 px-4 py-2 text-sm font-medium text-white hover:bg-leaf-700 transition-colors"
              >
                Go <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="mt-6">
              <p className="max-w-xl text-stone-600">
                Practice with topic-based quizzes, take timed exam simulations, and review your answers afterwards.
              </p>
              <Link
                to="/quiz/setup"
                className="mt-5 inline-block rounded-lg bg-leaf-600 px-6 py-3 text-white font-medium hover:bg-leaf-700 transition-colors"
              >
                Start a New Quiz
              </Link>
            </div>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {error}
        </p>
      )}

      {data && (
        <>
          <section aria-label="Your numbers" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatTile icon={Flame} label="Day streak" value={String(data.streak_days)} hint={streakHint(data.streak_days)} />
            <StatTile icon={CalendarCheck} label="Quizzes this week" value={String(data.quizzes_this_week)} hint="last 7 days" />
            <StatTile
              icon={Percent}
              label="Average score"
              value={data.total_quizzes > 0 ? `${data.average_score_percentage}%` : '—'}
              hint={`${data.total_quizzes} completed`}
            />
            <StatTile
              icon={Award}
              label="Best score"
              value={data.best_score_percentage !== null ? `${data.best_score_percentage}%` : '—'}
            />
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <section className="lg:col-span-2 rounded-xl border border-stone-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-stone-700">Recent quizzes</h2>
                <Link to="/history" className="text-xs font-medium text-leaf-700 hover:underline">
                  View all
                </Link>
              </div>
              {data.recent_quizzes.length === 0 ? (
                <p className="mt-4 text-sm text-stone-500">Nothing yet. Your finished quizzes will show up here.</p>
              ) : (
                <ul className="mt-3 divide-y divide-stone-100">
                  {data.recent_quizzes.map((quiz) => (
                    <li key={quiz.id}>
                      <Link
                        to={`/results/${quiz.id}`}
                        className="flex items-center justify-between gap-3 py-2.5 hover:bg-stone-50 -mx-2 px-2 rounded-md"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-stone-800">
                            {quiz.topic ?? 'Mixed topics'}
                          </span>
                          <span className="block text-xs text-stone-500">
                            {formatDate(quiz.completed_at)} · {quiz.question_count} questions
                          </span>
                        </span>
                        {quiz.score_percentage !== null && <ScoreBadge percentage={quiz.score_percentage} />}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <div className="space-y-6">
              <DailyGoal done={data.activity.at(-1)?.quizzes ?? 0} />

              <section className="rounded-xl border border-stone-200 bg-white p-5">
                <h2 className="text-sm font-semibold text-stone-700 mb-3">Last 14 days</h2>
                <ActivityStrip days={data.activity} />
                <p className="mt-2 text-xs text-stone-500">Darker means more quizzes finished that day.</p>
              </section>

              <section className="rounded-xl border border-stone-200 bg-white p-5">
                <h2 className="text-sm font-semibold text-stone-700 mb-3">Your material</h2>
                <dl className="space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <dt className="flex items-center gap-2 text-stone-500">
                      <FileText className="h-4 w-4" aria-hidden="true" /> Documents ready
                    </dt>
                    <dd className="font-semibold text-stone-800">{data.documents_ready}</dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="flex items-center gap-2 text-stone-500">
                      <NotebookPen className="h-4 w-4" aria-hidden="true" /> Mistakes to review
                    </dt>
                    <dd className="font-semibold text-stone-800">
                      <Link to="/mistakes" className="hover:underline">
                        {data.open_mistakes}
                      </Link>
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="flex items-center gap-2 text-stone-500">
                      <Database className="h-4 w-4" aria-hidden="true" /> Questions in the bank
                    </dt>
                    <dd className="font-semibold text-stone-800">{data.questions_in_bank}</dd>
                  </div>
                </dl>
              </section>
            </div>
          </div>
        </>
      )}

      <section aria-label="All sections">
        <h2 className="text-sm font-semibold text-stone-700 mb-3">Jump to</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {QUICK_LINKS.map(({ to, icon: Icon, title, description }) => (
            <Link
              key={to}
              to={to}
              className="flex items-start gap-3 rounded-xl border border-stone-200 bg-white p-4 hover:border-leaf-300 hover:shadow-sm transition-all"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-leaf-100 text-leaf-700">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-sm font-medium text-stone-900">{title}</span>
                <span className="block mt-0.5 text-xs text-stone-500">{description}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}
