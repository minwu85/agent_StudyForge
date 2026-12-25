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
  Medal,
  NotebookPen,
  Percent,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ScoreBadge } from '../../components/common/ScoreBadge'
import { ActivityStrip } from '../../components/dashboard/ActivityStrip'
import { CustomisePanel } from '../../components/dashboard/CustomisePanel'
import { DailyGoal } from '../../components/dashboard/DailyGoal'
import { StatTile } from '../../components/dashboard/StatTile'
import { TodayBox } from '../../components/plan/TodayBox'
import { LevelPrompt } from '../../components/skills/LevelPrompt'
import { LevelUpNotice } from '../../components/skills/LevelUpNotice'
import { ACCENTS, type Accent } from '../../components/ui/accents'
import { LoadError } from '../../components/ui/LoadError'
import { formatDate, greeting } from '../../lib/format'
import { useDailyGoal } from '../../lib/useDailyGoal'
import { useSkills } from '../../lib/useSkills'
import { SMALL_WIDGETS, STANDARD_LAYOUT } from '../../lib/widgets'
import { getDashboard } from '../../services/dashboardApi'
import { getPlan } from '../../services/planApi'
import { getDashboardPreferences } from '../../services/preferenceApi'
import type { DashboardResponse } from '../../types/Dashboard'
import type { PlanResponse } from '../../types/Plan'
import type { DashboardPreferences, WidgetId } from '../../types/Preferences'

const QUICK_LINKS: { to: string; icon: typeof Bot; title: string; description: string; accent: Accent }[] = [
  { to: '/assistant', icon: Bot, title: 'Assistant', description: 'Ask in plain words; the right agent handles it.', accent: 'sky' },
  { to: '/documents', icon: FileText, title: 'Documents', description: 'Upload lecture PDFs and search them.', accent: 'amber' },
  { to: '/study', icon: Sparkles, title: 'Study', description: 'Ask a question, get grounded material.', accent: 'violet' },
  { to: '/tutor', icon: GraduationCap, title: 'Tutor', description: 'Adaptive, passage-by-passage practice.', accent: 'rose' },
  { to: '/topics', icon: Layers, title: 'Topics', description: 'What each topic covers, and a quiz on any of them.', accent: 'teal' },
  { to: '/quiz/setup', icon: ClipboardList, title: 'Quiz', description: 'A timed exam by week, topic or difficulty.', accent: 'leaf' },
  { to: '/coding', icon: Code, title: 'Coding', description: 'Write Python and get it tested.', accent: 'sky' },
  { to: '/mistakes', icon: NotebookPen, title: 'Mistakes', description: 'Questions you got wrong, and a quiz to fix them.', accent: 'rose' },
  { to: '/plan', icon: CalendarCheck, title: 'Study plan', description: 'What to review today, and what comes back when.', accent: 'sky' },
  { to: '/history', icon: History, title: 'History', description: 'Every quiz you have taken, to review or retake.', accent: 'violet' },
  { to: '/progress', icon: BarChart3, title: 'Progress', description: 'Scores over time and weak topics.', accent: 'teal' },
  { to: '/skills', icon: Medal, title: 'My levels', description: 'Your level in each topic, and a short quiz to find it.', accent: 'amber' },
]

function streakHint(days: number): string {
  if (days === 0) return 'Finish a quiz today to start one'
  if (days === 1) return 'Keep it going tomorrow'
  return 'days in a row'
}

export function Home() {
  const [data, setData] = useState<DashboardResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Levels are a bonus on this page: if they cannot be loaded, nothing here says so.
  const { skills, failed: skillsFailed, reload: reloadSkills } = useSkills()
  const daily = useDailyGoal()
  // The saved layout: undefined while loading, null when it could not be read.
  const [preferences, setPreferences] = useState<DashboardPreferences | null | undefined>(undefined)
  const [customising, setCustomising] = useState(false)
  const customiseButton = useRef<HTMLButtonElement>(null)
  const wasCustomising = useRef(false)
  // undefined while loading; null when there is no plan to show, and the dashboard's next step stands in for it.
  const [plan, setPlan] = useState<PlanResponse | null | undefined>(undefined)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    getDashboard()
      .then(setData)
      .catch(() => setError('Could not load your dashboard. Is the backend running? The pages below still work once it is.'))
    getPlan()
      .then(setPlan)
      .catch(() => setPlan(null))
    getDashboardPreferences()
      .then(setPreferences)
      .catch(() => setPreferences(null))
  }, [attempt])

  // Everything the page is made of is asked for again, as when it opened.
  const retry = () => {
    setError(null)
    setPlan(undefined)
    setPreferences(undefined)
    setAttempt((n) => n + 1)
    if (daily.unavailable) daily.retry()
    if (skillsFailed) void reloadSkills()
  }

  // Closing the panel gives focus back to the button that opened it (which was disabled while it was open).
  useLayoutEffect(() => {
    if (!customising && wasCustomising.current) customiseButton.current?.focus()
    wasCustomising.current = customising
  }, [customising])

  // The cards appear once everything that decides what is on the page has answered, so nothing moves afterwards.
  const ready =
    (data !== null || error !== null) &&
    preferences !== undefined &&
    daily.goal !== null &&
    (skills !== null || skillsFailed)
  // Without the numbers only the section links can show, hidden or not: they are the way on.
  const cards: WidgetId[] = !ready
    ? []
    : data
      ? (preferences?.widgets ?? STANDARD_LAYOUT).filter((w) => w.visible).map((w) => w.id)
      : ['jump']

  const card = (id: WidgetId): ReactNode => {
    if (id === 'jump') {
      return (
        <section aria-label="All sections">
          <h2 className="text-sm font-semibold text-stone-700 mb-3">Jump to</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {QUICK_LINKS.map(({ to, icon: Icon, title, description, accent }, index) => (
              <Link
                key={to}
                to={to}
                style={{ animationDelay: `${index * 40}ms` }}
                className={`animate-rise lift group flex items-start gap-3 rounded-2xl border border-stone-200 bg-white p-4 ${ACCENTS[accent].hover}`}
              >
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${ACCENTS[accent].chip}`}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2 text-sm font-semibold text-stone-900">
                    {title}
                    <ArrowRight
                      className="h-4 w-4 text-stone-500 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100 group-focus-visible:opacity-100"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="block mt-0.5 text-xs text-stone-600">{description}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )
    }
    if (!data) return null
    switch (id) {
      case 'numbers':
        return (
          <section aria-label="Your numbers" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatTile accent="amber" icon={Flame} label="Day streak" value={String(data.streak_days)} hint={streakHint(data.streak_days)} />
            <StatTile accent="sky" icon={CalendarCheck} label="Quizzes this week" value={String(data.quizzes_this_week)} hint="last 7 days" />
            <StatTile
              accent="teal"
              icon={Percent}
              label="Average score"
              value={data.total_quizzes > 0 ? `${data.average_score_percentage}%` : '—'}
              hint={`${data.total_quizzes} completed`}
            />
            <StatTile
              accent="violet"
              icon={Award}
              label="Best score"
              value={data.best_score_percentage !== null ? `${data.best_score_percentage}%` : '—'}
            />
          </section>
        )
      case 'recent':
        return (
          <section className="rounded-2xl border border-stone-200 bg-white p-5">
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
        )
      case 'goal':
        return daily.goal === null ? null : (
          <DailyGoal done={data.activity.at(-1)?.quizzes ?? 0} daily={{ ...daily, goal: daily.goal }} />
        )
      case 'activity':
        return (
          <section className="rounded-2xl border border-stone-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-stone-700 mb-3">Last 14 days</h2>
            <ActivityStrip days={data.activity} />
            <p className="mt-2 text-xs text-stone-500">Darker means more quizzes finished that day.</p>
          </section>
        )
      case 'material':
        return (
          <section className="rounded-2xl border border-stone-200 bg-white p-5">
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
        )
    }
  }

  return (
    <div className="space-y-8">
      <section
        aria-label="Welcome"
        className="animate-rise relative overflow-hidden rounded-3xl bg-leaf-800 bg-linear-to-br from-leaf-800 via-leaf-700 to-emerald-700 text-white shadow-(--shadow-card)"
      >
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-white/10" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 right-24 h-64 w-64 rounded-full bg-emerald-300/10" />
        <div aria-hidden="true" className="pointer-events-none absolute -left-10 bottom-0 h-40 w-40 rounded-full bg-leaf-300/10" />

        <div className="relative px-6 py-9 md:px-10 md:py-11">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm font-medium text-white [--on:emerald-700]">{greeting(new Date().getHours())}</p>
            {data && data.streak_days > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white [--on:emerald-700]">
                <Flame className="h-3.5 w-3.5" aria-hidden="true" /> {data.streak_days} day streak
              </span>
            )}
          </div>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-white md:text-4xl [--on:emerald-700]">Welcome to StudyForge</h1>

          {preferences?.welcome_note && (
            <p className="mt-2 max-w-xl whitespace-pre-line break-words text-white [--on:emerald-700]">
              {preferences.welcome_note}
            </p>
          )}

          {plan === undefined || (plan === null && !data && !error) ? (
            <div aria-hidden="true" className="mt-6 h-44 max-w-xl rounded-2xl border border-white/20 bg-white/10" />
          ) : plan ? (
            <TodayBox plan={plan} />
          ) : data ? (
            <div className="mt-6 max-w-xl rounded-2xl border border-white/20 bg-white/10 p-5 backdrop-blur-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-white [--on:emerald-700]">Your next step</p>
              <p className="mt-1 text-lg font-semibold text-white [--on:emerald-700]">{data.next_step.title}</p>
              <p className="mt-1 text-sm text-white [--on:emerald-700]">{data.next_step.description}</p>
              <Link
                to={data.next_step.link}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-amber-300 px-5 py-2.5 text-sm font-semibold text-amber-950 shadow-sm transition hover:bg-amber-200"
              >
                Go <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="mt-6">
              <p className="max-w-xl text-white [--on:emerald-700]">
                Practice with topic-based quizzes, take timed exam simulations, and review your answers afterwards.
              </p>
              <Link
                to="/quiz/setup"
                className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-amber-300 px-6 py-3 font-semibold text-amber-950 shadow-sm transition hover:bg-amber-200"
              >
                Start a New Quiz
              </Link>
            </div>
          )}
        </div>
      </section>

      {error && (
        <LoadError onRetry={retry} className="">
          {error}
        </LoadError>
      )}

      {ready && skills && (
        <>
          <LevelUpNotice events={skills.events} />
          <LevelPrompt skills={skills} onDone={reloadSkills} />
        </>
      )}

      {ready && data && preferences && (
        <div className="flex justify-end">
          <button
            ref={customiseButton}
            type="button"
            onClick={() => setCustomising(true)}
            disabled={customising}
            className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> Customise
          </button>
        </div>
      )}
      {ready && data && preferences === null && (
        <p className="text-right text-xs text-stone-500">Your saved layout could not be loaded, so this is the standard one.</p>
      )}
      {customising && preferences && (
        <CustomisePanel
          preferences={preferences}
          onSaved={(saved) => {
            setPreferences(saved)
            setCustomising(false)
          }}
          onClose={() => setCustomising(false)}
        />
      )}

      {!ready && (
        <div role="status" aria-label="Loading your dashboard" className="h-96 rounded-2xl border border-stone-200 bg-white" />
      )}
      {ready && cards.length === 0 && (
        <p className="rounded-2xl border border-stone-200 bg-white p-5 text-sm text-stone-600">
          Everything is hidden. Use Customise to bring cards back.
        </p>
      )}
      <div className="flex flex-wrap items-stretch gap-6">
        {cards.map((id) => (
          <div key={id} data-widget={id} className={SMALL_WIDGETS.has(id) ? 'min-w-0 flex-1 basis-64 *:h-full' : 'w-full'}>
            {card(id)}
          </div>
        ))}
      </div>
    </div>
  )
}
