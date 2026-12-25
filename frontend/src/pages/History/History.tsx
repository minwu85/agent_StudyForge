import { Fragment, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, Search } from 'lucide-react'
import { isRepeatClick } from '../../lib/clicks'
import { usePageNavigate } from '../../hooks/usePageNavigate'
import { downloadTextFile, historyToCsv } from '../../lib/csv'
import { messageFrom } from '../../lib/apiError'
import { useDebounced } from '../../lib/useDebounced'
import { getHistory, type ArchiveFilter } from '../../services/dashboardApi'
import { bulkQuizzes, deleteQuiz, getTopics, retakeQuiz, updateQuiz } from '../../services/quizApi'
import type { BulkQuizAction } from '../../types/Quiz'
import type { QuizHistoryItem } from '../../types/Dashboard'
import type { TopicSummary } from '../../types/Question'
import type { QuizStatus } from '../../types/Quiz'
import { LoadError } from '../../components/ui/LoadError'
import { PageHeader } from '../../components/ui/PageHeader'
import { QuizRow } from './QuizRow'

const PAGE_SIZE = 10
const EXPORT_PAGE_SIZE = 100 // the largest page the backend allows

type StatusFilter = QuizStatus | 'all'

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All quizzes' },
  { value: 'completed', label: 'Completed' },
  { value: 'in_progress', label: 'In progress' },
]

const ARCHIVE_OPTIONS: { value: ArchiveFilter; label: string }[] = [
  { value: 'exclude', label: 'Active' },
  { value: 'only', label: 'Archived' },
  { value: 'include', label: 'Active and archived' },
]

interface Notice {
  text: string
  /** Set after archiving: restoring these is the undo. */
  undo?: number[]
}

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
  const [search, setSearch] = useState('')
  const [archived, setArchived] = useState<ArchiveFilter>('exclude')
  const [reloads, setReloads] = useState(0)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [working, setWorking] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false)
  const [keptSelected, setKeptSelected] = useState(false) // focus goes back to "Delete selected"
  const moreToken = useRef(0)
  const navigate = usePageNavigate()
  const q = useDebounced(search.trim())

  // One key per combination of filters. A page of results is only ever shown for the key it was fetched for, so a
  // slow answer for an old filter can never replace the list the student is looking at now.
  const key = `${status}|${topic}|${q}|${archived}`
  const query = {
    status: status === 'all' ? undefined : status,
    topic,
    q: q || undefined,
    archived: archived === 'exclude' ? undefined : archived,
  }
  const showing = page?.key === key ? page : null
  const loading = !showing && failedKey !== key
  const error =
    failedKey === key ? 'Could not load your quiz history. Is the backend running?' : (moreError ?? exportError)
  const items = showing?.items ?? []
  const total = showing?.total ?? 0
  // The selection only ever counts quizzes that are on screen now (a list that was reloaded may have lost some).
  const selectedIds = items.filter((quiz) => selected.has(quiz.id)).map((quiz) => quiz.id)
  const allSelected = items.length > 0 && selectedIds.length === items.length
  const toggleOne = (id: number, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })
  const toggleAll = (on: boolean) => setSelected(on ? new Set(items.map((quiz) => quiz.id)) : new Set())

  useEffect(() => {
    getTopics()
      .then(setTopics)
      .catch(() => undefined) // the topic filter is a convenience; the list works without it
  }, [])

  useEffect(() => {
    let stale = false
    getHistory({
      status: status === 'all' ? undefined : status,
      topic,
      q: q || undefined,
      archived: archived === 'exclude' ? undefined : archived,
      limit: PAGE_SIZE,
      offset: 0,
    })
      .then((result) => {
        if (!stale) setPage({ key, items: result.items, total: result.total })
      })
      .catch(() => {
        if (!stale) setFailedKey(key)
      })
    return () => {
      stale = true
    }
  }, [key, status, topic, q, archived, reloads])

  const changeFilter = (apply: () => void) => {
    moreToken.current += 1 // a "load more" still in flight belongs to the old filter
    setLoadingMore(false)
    setMoreError(null)
    setFailedKey(null)
    setSelected(new Set()) // a selection belongs to the list it was made in
    setConfirmBulkDelete(false)
    setNotice(null)
    setActionError(null)
    apply()
  }

  // Ask for the first page again after something changed. A "load more" still in flight belongs to the old list.
  const refresh = () => {
    moreToken.current += 1
    setLoadingMore(false)
    setMoreError(null)
    setFailedKey(null)
    setReloads((n) => n + 1)
  }

  // One action at a time: every button is disabled while `working`, and this refuses a second call as well.
  const run = async (job: () => Promise<Notice | null>, failure: string) => {
    if (working) return
    setWorking(true)
    setActionError(null)
    setNotice(null)
    try {
      setNotice(await job())
      setSelected(new Set())
      setConfirmBulkDelete(false)
      refresh()
    } catch (problem) {
      setActionError(messageFrom(problem, failure))
    } finally {
      setWorking(false)
    }
  }

  const rowActions = (quizId: number, name: string) => ({
    rename: (title: string) =>
      run(
        async () => (await updateQuiz(quizId, { title }), { text: 'Renamed.' }),
        'Could not rename the quiz. Try again.',
      ),
    archive: () =>
      run(
        async () => (await updateQuiz(quizId, { archived: true }), { text: `Archived “${name}”.`, undo: [quizId] }),
        'Could not archive the quiz. Try again.',
      ),
    restore: () =>
      run(
        async () => (await updateQuiz(quizId, { archived: false }), { text: `Restored “${name}”.` }),
        'Could not restore the quiz. Try again.',
      ),
    remove: () =>
      run(
        async () => (await deleteQuiz(quizId), { text: `Deleted “${name}”.` }),
        'Could not delete the quiz. Try again.',
      ),
    retake: () =>
      run(async () => {
        const again = await retakeQuiz(quizId)
        navigate(`/quiz/${again.id}`)
        return null
      }, 'Could not start the retake. Try again.'),
  })

  const bulk = (action: BulkQuizAction, ids: number[]) =>
    run(async () => {
      const { affected, skipped } = await bulkQuizzes(ids, action)
      const verb = {
        archive: 'archived',
        restore: 'restored',
        delete: 'deleted',
      }[action]
      const skippedNote = skipped > 0 ? ` ${skipped} could not be changed.` : ''
      return {
        text: `${affected} ${affected === 1 ? 'quiz' : 'quizzes'} ${verb}.${skippedNote}`,
        undo: action === 'archive' && affected > 0 ? ids : undefined,
      }
    }, `Could not ${action} the selected quizzes. Try again.`)

  // Exports every quiz that matches the filters, not only the ones loaded so far.
  const exportCsv = async () => {
    setExporting(true)
    setExportError(null)
    try {
      const all: QuizHistoryItem[] = []
      let expected = Infinity
      while (all.length < expected) {
        const result = await getHistory({
          ...query,
          limit: EXPORT_PAGE_SIZE,
          offset: all.length,
        })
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
          prev && prev.key === key
            ? {
                key,
                items: [...prev.items, ...result.items],
                total: result.total,
              }
            : prev,
        )
      })
      .catch(() => {
        if (mine === moreToken.current)
          setMoreError('Could not load more quizzes. The ones above are still here; try again.')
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
          <label htmlFor="history-search" className="block text-xs font-medium text-stone-500 mb-1">
            Search
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-stone-500"
              aria-hidden="true"
            />
            <input
              id="history-search"
              type="search"
              value={search}
              maxLength={120}
              onChange={(e) => changeFilter(() => setSearch(e.target.value))}
              placeholder="Title or topic"
              className="w-52 rounded-md border border-stone-300 bg-white py-2 pl-8 pr-3 text-sm"
            />
          </div>
        </div>

        <div>
          <label htmlFor="history-archived" className="block text-xs font-medium text-stone-500 mb-1">
            Archive
          </label>
          <select
            id="history-archived"
            value={archived}
            onChange={(e) => changeFilter(() => setArchived(e.target.value as ArchiveFilter))}
            className="rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"
          >
            {ARCHIVE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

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

      {failedKey === key ? (
        <LoadError onRetry={refresh}>{error}</LoadError>
      ) : (
        (error ?? actionError) && (
          <p role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error ?? actionError}
          </p>
        )
      )}

      {notice && (
        <p
          role="status"
          className="mb-4 flex flex-wrap items-center gap-3 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700"
        >
          {notice.text}
          {notice.undo && (
            <button
              onClick={() => bulk('restore', notice.undo as number[])}
              disabled={working}
              className="rounded-md border border-emerald-300 px-2 py-0.5 text-xs font-semibold hover:bg-emerald-100 disabled:opacity-50"
            >
              Undo
            </button>
          )}
        </p>
      )}

      {selectedIds.length > 0 && (
        <div
          role="region"
          aria-label="Selected quizzes"
          className="mb-4 flex flex-wrap items-center gap-2 rounded-md border border-stone-300 bg-white px-3 py-2"
        >
          <p className="mr-2 text-sm font-medium text-stone-800">{selectedIds.length} selected</p>
          {confirmBulkDelete ? (
            // Keyed, so React never turns one of these buttons into one of the other set under the pointer or focus.
            <Fragment key="confirm">
              <span className="text-sm text-red-700">
                Delete {selectedIds.length === 1 ? 'this quiz' : `these ${selectedIds.length} quizzes`}? This cannot be
                undone.
              </span>
              <button
                onClick={(e) => {
                  if (isRepeatClick(e)) return
                  setKeptSelected(false)
                  void bulk('delete', selectedIds)
                }}
                disabled={working}
                className="rounded-md bg-red-800 px-3 py-1 text-xs font-semibold text-white hover:bg-red-900 disabled:opacity-50"
              >
                Yes, delete
              </button>
              <button
                autoFocus
                onClick={(e) => {
                  if (isRepeatClick(e)) return
                  setConfirmBulkDelete(false)
                  setKeptSelected(true)
                }}
                className="rounded-md border border-stone-300 px-3 py-1 text-xs font-medium hover:bg-stone-50"
              >
                Keep them
              </button>
            </Fragment>
          ) : (
            <Fragment key="actions">
              {archived !== 'only' && (
                <button
                  onClick={() => bulk('archive', selectedIds)}
                  disabled={working}
                  className="rounded-md border border-stone-300 px-3 py-1 text-xs font-medium hover:bg-stone-50 disabled:opacity-50"
                >
                  Archive selected
                </button>
              )}
              {archived !== 'exclude' && (
                <button
                  onClick={() => bulk('restore', selectedIds)}
                  disabled={working}
                  className="rounded-md border border-stone-300 px-3 py-1 text-xs font-medium hover:bg-stone-50 disabled:opacity-50"
                >
                  Restore selected
                </button>
              )}
              <button
                autoFocus={keptSelected}
                onBlur={() => setKeptSelected(false)} // only the return from the question: never again later
                onClick={() => setConfirmBulkDelete(true)}
                disabled={working}
                className="rounded-md border border-red-300 px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                Delete selected
              </button>
              <button
                onClick={() => setSelected(new Set())}
                className="rounded-md px-3 py-1 text-xs font-medium text-stone-600 hover:bg-stone-100"
              >
                Clear selection
              </button>
            </Fragment>
          )}
        </div>
      )}

      {loading ? (
        <p className="text-stone-500">Loading history…</p>
      ) : items.length === 0 && !error ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-10 text-center">
          <p className="text-stone-600">
            {status === 'all' && !topic && !q && archived === 'exclude'
              ? 'You have no quizzes to show here yet.'
              : 'No quizzes match these filters.'}
          </p>
          {status === 'all' && !topic && !q && archived === 'exclude' && (
            <p className="mt-1 text-sm text-stone-500">Put some away? Choose “Archived” under Archive to see them.</p>
          )}
          <Link
            to="/quiz/setup"
            className="mt-4 inline-block rounded-md bg-leaf-600 px-4 py-2 text-sm font-medium text-white hover:bg-leaf-700"
          >
            Start a quiz
          </Link>
        </div>
      ) : (
        <>
          <label className="mb-2 inline-flex items-center gap-2 text-xs font-medium text-stone-500">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={(e) => toggleAll(e.target.checked)}
              className="h-4 w-4 rounded border-stone-300"
            />
            Select all on this page
          </label>
          <ul className="motion-stagger space-y-3">
            {items.map((quiz) => (
              <QuizRow
                key={quiz.id}
                quiz={quiz}
                selected={selected.has(quiz.id)}
                busy={working}
                onSelect={(on) => toggleOne(quiz.id, on)}
                actions={rowActions(quiz.id, quiz.display_title)}
              />
            ))}
          </ul>
        </>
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
