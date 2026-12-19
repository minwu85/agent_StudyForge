import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download } from 'lucide-react'
import { ScoreBadge } from '../../components/common/ScoreBadge'
import { downloadTextFile, historyToCsv } from '../../lib/csv'
import { formatDate, formatDuration, quizSetupLink } from '../../lib/format'
import { getHistory } from '../../services/dashboardApi'
import { getTopics } from '../../services/quizApi'
import type { QuizHistoryItem } from '../../types/Dashboard'
import type { TopicSummary } from '../../types/Question'
import type { QuizStatus } from '../../types/Quiz'
import { PageHeader } from '../../components/ui/PageHeader'

const PAGE_SIZE = 10
const EXPORT_PAGE_SIZE = 100 // the largest page the backend allows

type StatusFilter = QuizStatus | 'all'

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All quizzes' },
  { value: 'completed', label: 'Completed' },
  { value: 'in_progress', label: 'In progress' },
]

interface Page {
  key: string
  items: QuizHistoryItem[]
  total: number
}

export function History() {
  const [status, setStatus] = useState<StatusFilter>('all')
  const [topic, setTopic] = useState('')
  const [topics, setTopics] = useState<TopicSummary[]>([])
  const [page, setPage] = useState<Page | null>(null)
  const [failedKey, setFailedKey] = useState<string | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const moreToken = useRef(0)

  // One key per combination of filters. A page of results is only ever shown for the key it was fetched for, so a
  // slow answer for an old filter can never replace the list the student is looking at now.
  const key = `${status}|${topic}`
  const query = { status: status === 'all' ? undefined : status, topic }
  const showing = page?.key === key ? page : null
  const loading = !showing && failedKey !== key
  const error =
    failedKey === key ? 'Could not load your quiz history. Is the backend running?' : (moreError ?? exportError)
  const items = showing?.items ?? []
  const total = showing?.total ?? 0

  useEffect(() => {
    getTopics()
      .then(setTopics)
      .catch(() => undefined) // the topic filter is a convenience; the list works without it
  }, [])

  useEffect(() => {
    let stale = false
    getHistory({ status: status === 'all' ? undefined : status, topic, limit: PAGE_SIZE, offset: 0 })
      .then((result) => {
        if (!stale) setPage({ key, items: result.items, total: result.total })
      })
      .catch(() => {
        if (!stale) setFailedKey(key)
      })
    return () => {
      stale = true
    }
  }, [key, status, topic])

  const changeFilter = (apply: () => void) => {
    moreToken.current += 1 // a "load more" still in flight belongs to the old filter
    setLoadingMore(false)
    setMoreError(null)
    setFailedKey(null)
    apply()
  }

  // Exports every quiz that matches the filters, not only the ones loaded so far.
  const exportCsv = async () => {
    setExporting(true)
    setExportError(null)
    try {
      const all: QuizHistoryItem[] = []
      let expected = Infinity
      while (all.length < expected) {
        const result = await getHistory({ ...query, limit: EXPORT_PAGE_SIZE, offset: all.length })
        expected = result.total
        if (result.items.length === 0) break
        all.push(...result.items)
      }
      downloadTextFile('studyforge-history.csv', historyToCsv(all))
    } catch {
      setExportError('Could not export your history. Please try again.')
    } finally {
      setExporting(false)
    }
  }

  const loadMore = () => {
    const mine = ++moreToken.current
    setLoadingMore(true)
    setMoreError(null)
    getHistory({ ...query, limit: PAGE_SIZE, offset: items.length })
      .then((result) => {
        if (mine !== moreToken.current) return
        setPage((prev) =>
          prev && prev.key === key ? { key, items: [...prev.items, ...result.items], total: result.total } : prev,
        )
      })
      .catch(() => {
        if (mine === moreToken.current) setMoreError('Could not load more quizzes. The ones above are still here; try again.')
      })
      .finally(() => {
        if (mine === moreToken.current) setLoadingMore(false)
      })
  }

  return (
    <div>
      <PageHeader path="/history" title="History" />
      <p className="text-sm text-stone-500 mb-6">Every quiz you have started, newest first.</p>

      <div className="mb-5 flex flex-wrap items-end gap-4">
        <div>
          <label htmlFor="history-status" className="block text-xs font-medium text-stone-500 mb-1">
            Show
          </label>
          <select
            id="history-status"
            value={status}
            onChange={(e) => changeFilter(() => setStatus(e.target.value as StatusFilter))}
            className="rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"
          >
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        {topics.length > 0 && (
          <div>
            <label htmlFor="history-topic" className="block text-xs font-medium text-stone-500 mb-1">
              Topic
            </label>
            <select
              id="history-topic"
              value={topic}
              onChange={(e) => changeFilter(() => setTopic(e.target.value))}
              className="rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Any topic</option>
              {topics.map((t) => (
                <option key={t.topic} value={t.topic}>
                  {t.topic}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="ml-auto flex items-center gap-3">
          {!loading && failedKey !== key && !moreError && (
            <p className="text-sm text-stone-500" aria-live="polite">
              Showing {items.length} of {total}
            </p>
          )}
          {total > 0 && (
            <button
              onClick={exportCsv}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3 py-2 text-sm font-medium hover:bg-stone-50 disabled:opacity-50"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {exporting ? 'Exporting…' : 'Export CSV'}
            </button>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-stone-500">Loading history…</p>
      ) : items.length === 0 && !error ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-10 text-center">
          <p className="text-stone-600">
            {status === 'all' && !topic ? 'You have not taken a quiz yet.' : 'No quizzes match these filters.'}
          </p>
          <Link
            to="/quiz/setup"
            className="mt-4 inline-block rounded-md bg-leaf-600 px-4 py-2 text-sm font-medium text-white hover:bg-leaf-700"
          >
            Start a quiz
          </Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((quiz) => (
            <li key={quiz.id} className="rounded-xl border border-stone-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-stone-900">{quiz.topic ?? 'Mixed topics'}</p>
                  <p className="mt-0.5 text-xs text-stone-500">
                    {formatDate(quiz.completed_at ?? quiz.started_at)} · {quiz.question_count} questions
                    {quiz.difficulty && ` · ${quiz.difficulty}`}
                    {quiz.time_taken_seconds !== null && ` · ${formatDuration(quiz.time_taken_seconds)}`}
                  </p>
                </div>

                {quiz.status === 'completed' && quiz.score_percentage !== null ? (
                  <div className="text-right">
                    <ScoreBadge percentage={quiz.score_percentage} />
                    <p className="mt-1 text-xs text-stone-500">
                      {quiz.correct_count} of {quiz.question_count} correct
                    </p>
                  </div>
                ) : (
                  <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                    In progress
                  </span>
                )}
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {quiz.status === 'completed' ? (
                  <>
                    <Link
                      to={`/results/${quiz.id}`}
                      className="rounded-md border border-stone-300 px-3 py-1.5 text-xs font-medium hover:bg-stone-50"
                    >
                      Review
                    </Link>
                    <Link
                      to={quizSetupLink(quiz.topic, quiz.difficulty)}
                      className="rounded-md border border-leaf-300 bg-leaf-50 px-3 py-1.5 text-xs font-medium text-leaf-800 hover:bg-leaf-100"
                    >
                      Retake
                    </Link>
                  </>
                ) : (
                  <Link
                    to={`/quiz/${quiz.id}`}
                    className="rounded-md bg-leaf-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-leaf-700"
                  >
                    Resume
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {!loading && items.length < total && (
        <div className="mt-5 text-center">
          <button
            onClick={loadMore}
            disabled={loadingMore}
            className="rounded-md border border-stone-300 bg-white px-5 py-2 text-sm font-medium hover:bg-stone-50 disabled:opacity-50"
          >
            {loadingMore ? 'Loading…' : 'Load more'}
          </button>
        </div>
      )}
    </div>
  )
}
