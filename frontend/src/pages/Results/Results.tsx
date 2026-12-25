import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ScoreRing } from '../../components/results/ScoreRing'
import { LevelUpNotice } from '../../components/skills/LevelUpNotice'
import { QuizProblem } from '../../components/quiz/QuizProblem'
import { statusOf } from '../../lib/apiError'
import { formatDuration, quizSetupLink, scoreBand } from '../../lib/format'
import { useSkills } from '../../lib/useSkills'
import { getResultSummary, getReview } from '../../services/quizApi'
import type { ResultSummary, ReviewItem, ReviewResponse } from '../../types/Result'

type Filter = 'all' | 'wrong' | 'flagged' | 'unanswered'

const isUnanswered = (item: ReviewItem) => item.selected_answer === null
const isWrong = (item: ReviewItem) => item.selected_answer !== null && item.is_correct !== true

const FILTERS: { value: Filter; label: string; matches: (item: ReviewItem) => boolean }[] = [
  { value: 'all', label: 'All', matches: () => true },
  { value: 'wrong', label: 'Wrong', matches: isWrong },
  { value: 'flagged', label: 'Flagged', matches: (item) => item.flagged },
  { value: 'unanswered', label: 'Unanswered', matches: isUnanswered },
]

const MESSAGES = {
  strong: 'Strong result. Keep it up.',
  ok: 'A decent start. The topics below show where to focus.',
  weak: 'This one was tough. Review what you missed, then try again.',
}

interface TopicResult {
  topic: string
  correct: number
  total: number
  percentage: number
}

function topicBreakdown(items: ReviewItem[]): TopicResult[] {
  const byTopic = new Map<string, { correct: number; total: number }>()
  for (const item of items) {
    const entry = byTopic.get(item.question.topic) ?? { correct: 0, total: 0 }
    entry.total += 1
    if (item.is_correct === true) entry.correct += 1
    byTopic.set(item.question.topic, entry)
  }
  return [...byTopic.entries()]
    .map(([topic, { correct, total }]) => ({ topic, correct, total, percentage: Math.round((100 * correct) / total) }))
    .sort((a, b) => a.percentage - b.percentage || a.topic.localeCompare(b.topic))
}

export function Results() {
  const { quizId } = useParams<{ quizId: string }>()
  const [summary, setSummary] = useState<ResultSummary | null>(null)
  const [review, setReview] = useState<ReviewResponse | null>(null)
  // 'missing': there is no such quiz among this person's, so asking again would not help.
  const [summaryError, setSummaryError] = useState<'missing' | 'failed' | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [reviewError, setReviewError] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  // A level-up is a bonus here: if the levels cannot be loaded, the results simply show without it.
  const { skills } = useSkills()

  useEffect(() => {
    if (!quizId) return
    getResultSummary(Number(quizId))
      .then(setSummary)
      .catch((problem) => setSummaryError(statusOf(problem) === 404 ? 'missing' : 'failed'))
    getReview(Number(quizId))
      .then(setReview)
      .catch(() => setReviewError('Could not load the answer review. Your score above is unaffected.'))
  }, [quizId, attempt])

  const retry = () => {
    setSummaryError(null)
    setReviewError(null)
    setAttempt((n) => n + 1)
  }

  const items = review?.items
  const breakdown = useMemo(() => (items ? topicBreakdown(items) : []), [items])
  const counts = useMemo(
    () => Object.fromEntries(FILTERS.map((f) => [f.value, items ? items.filter(f.matches).length : 0])) as Record<Filter, number>,
    [items],
  )
  const shown = useMemo(() => {
    const active = FILTERS.find((f) => f.value === filter) ?? FILTERS[0]
    return items ? items.filter(active.matches) : []
  }, [items, filter])

  if (summaryError)
    return (
      <QuizProblem title="Quiz results" missing={summaryError === 'missing'} onRetry={retry}>
        Could not load results for this quiz.
      </QuizProblem>
    )
  if (!summary)
    return (
      <div>
        <h1 className="sr-only">Quiz results</h1>
        <p className="text-stone-500">Loading results…</p>
      </div>
    )

  // Worst topic that is not already perfect: the most useful thing to practise next.
  const weakest = breakdown.find((t) => t.percentage < 100)

  return (
    <div>
      {/* The score ring is the visual title; this gives screen-reader users a level-1 heading to land on. */}
      <h1 className="sr-only">Quiz results</h1>
      <div className="rounded-xl border border-stone-200 bg-white p-8 text-center">
        <ScoreRing percentage={summary.score_percentage} />
        <p className="mt-4 text-stone-700">
          {summary.correct_count} out of {summary.question_count} correct
        </p>
        <p className="mt-1 text-sm text-stone-500">{MESSAGES[scoreBand(summary.score_percentage)]}</p>
        {summary.time_taken_seconds !== null && (
          <p className="mt-1 text-sm text-stone-500">Completed in {formatDuration(summary.time_taken_seconds)}</p>
        )}

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            to="/quiz/setup"
            className="rounded-md bg-leaf-600 px-4 py-2 text-sm font-medium text-white hover:bg-leaf-700"
          >
            Take Another Quiz
          </Link>
          {weakest && (
            <Link
              to={quizSetupLink(weakest.topic, null)}
              className="rounded-md border border-leaf-300 bg-leaf-50 px-4 py-2 text-sm font-medium text-leaf-800 hover:bg-leaf-100"
            >
              Practice {weakest.topic}
            </Link>
          )}
          <Link to="/history" className="rounded-md border border-stone-300 px-4 py-2 text-sm font-medium hover:bg-stone-50">
            All quizzes
          </Link>
        </div>
      </div>

      {skills && skills.events.length > 0 && (
        <div className="mt-6">
          <LevelUpNotice events={skills.events} />
        </div>
      )}

      {reviewError && (
        <p role="alert" className="mt-6 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {reviewError}
        </p>
      )}
      {!review && !reviewError && <p className="mt-6 text-stone-500">Loading review…</p>}

      {review && (
        <>
          <section className="mt-6 rounded-xl border border-stone-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-stone-700 mb-3">By topic</h2>
            <ul className="space-y-3">
              {breakdown.map((t) => (
                <li key={t.topic}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="text-stone-700">{t.topic}</span>
                    <span className="text-stone-500">
                      {t.correct} of {t.total} <span className="text-stone-500">({t.percentage}%)</span>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-stone-100 overflow-hidden">
                    <div className="h-full rounded-full bg-leaf-500" style={{ width: `${Math.max(2, t.percentage)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-6" aria-label="Answer review">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <h2 className="mr-2 text-sm font-semibold text-stone-700">Review</h2>
              {FILTERS.map((f) => (
                <button
                  key={f.value}
                  onClick={() => setFilter(f.value)}
                  aria-pressed={filter === f.value}
                  className={`rounded-full border px-3 py-1 text-xs font-medium ${
                    filter === f.value
                      ? 'border-leaf-600 bg-leaf-600 text-white'
                      : 'border-stone-300 bg-white text-stone-600 hover:bg-stone-50'
                  }`}
                >
                  {f.label} ({counts[f.value]})
                </button>
              ))}
            </div>

            {shown.length === 0 && (
              <p className="rounded-lg border border-dashed border-stone-300 bg-white p-6 text-center text-sm text-stone-500">
                {filter === 'wrong' ? 'No wrong answers. Nicely done.' : 'Nothing here.'}
              </p>
            )}

            <div className="space-y-4">
              {shown.map((item) => (
                <div
                  key={item.question_order}
                  className={`rounded-lg border p-5 ${
                    item.is_correct ? 'border-emerald-200 bg-emerald-50' : 'border-red-200 bg-red-50'
                  }`}
                >
                  <p className="font-medium text-stone-900">
                    {item.question_order + 1}. {item.question.question_text}
                    {item.flagged && (
                      <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800">Flagged</span>
                    )}
                  </p>
                  <div className="mt-3 space-y-1 text-sm">
                    {(['A', 'B', 'C', 'D'] as const).map((key) => {
                      const text =
                        item.question[`option_${key.toLowerCase()}` as 'option_a' | 'option_b' | 'option_c' | 'option_d']
                      const isCorrectAnswer = key === item.question.correct_answer
                      const isSelected = key === item.selected_answer
                      return (
                        <p
                          key={key}
                          className={
                            isCorrectAnswer
                              ? 'font-semibold text-emerald-700'
                              : isSelected
                                ? 'font-semibold text-red-700'
                                : 'text-stone-600'
                          }
                        >
                          {key}. {text}
                          {isCorrectAnswer && ' ✓ Correct answer'}
                          {isSelected && !isCorrectAnswer && ' ✗ Your answer'}
                        </p>
                      )
                    })}
                    {isUnanswered(item) && <p className="text-stone-500 italic">You did not answer this question.</p>}
                  </div>
                  <p className="mt-3 text-sm text-stone-500">{item.question.explanation}</p>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  )
}
