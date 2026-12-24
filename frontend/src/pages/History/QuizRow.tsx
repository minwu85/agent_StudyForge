import { useState } from 'react'
import { Link } from 'react-router-dom'
import { isRepeatClick } from '../../lib/clicks'
import { ScoreBadge } from '../../components/common/ScoreBadge'
import { formatDate, formatDuration, quizSetupLink } from '../../lib/format'
import type { QuizHistoryItem } from '../../types/Dashboard'

export interface RowActions {
  rename: (title: string) => void
  archive: () => void
  restore: () => void
  remove: () => void
  retake: () => void
}

const SECONDARY =
  'rounded-md border border-stone-300 px-3 py-1.5 text-xs font-medium hover:bg-stone-50 disabled:opacity-50'

/**
 * One quiz in the list, with everything you can do to it. Renaming and the delete question are local to the row;
 * the work itself is done by the page, which runs one action at a time, so `busy` disables every button while one runs
 * (a double click can neither delete nor retake twice).
 */
export function QuizRow({
  quiz,
  selected,
  busy,
  onSelect,
  actions,
}: {
  quiz: QuizHistoryItem
  selected: boolean
  busy: boolean
  onSelect: (selected: boolean) => void
  actions: RowActions
}) {
  const [draft, setDraft] = useState<string | null>(null) // not null while renaming
  const [confirming, setConfirming] = useState(false)
  const [kept, setKept] = useState(false) // kept after being asked: focus goes back to "Delete"

  const saveName = (e: React.FormEvent) => {
    e.preventDefault()
    actions.rename(draft ?? '')
    setDraft(null)
  }

  return (
    <li
      className={`rounded-xl border bg-white p-4 ${quiz.archived ? 'border-stone-200 opacity-80' : 'border-stone-200'}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <input
            type="checkbox"
            checked={selected}
            onChange={(e) => onSelect(e.target.checked)}
            aria-label={`Select ${quiz.display_title}`}
            className="mt-1 h-4 w-4 rounded border-stone-300"
          />
          <div className="min-w-0">
            {draft === null ? (
              <p className="flex flex-wrap items-center gap-2 font-medium text-stone-900">
                <span className="break-words">{quiz.display_title}</span>
                {quiz.archived && (
                  <span className="rounded-full border border-stone-300 bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-600">
                    Archived
                  </span>
                )}
              </p>
            ) : (
              <form onSubmit={saveName} className="flex flex-wrap items-center gap-2">
                <input
                  autoFocus
                  value={draft}
                  maxLength={120}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.stopPropagation() // closes this box only, not a dialog or menu that might be listening above
                      setDraft(null)
                    }
                  }}
                  aria-label="Quiz name"
                  placeholder={quiz.topic ?? 'Mixed quiz'}
                  className="w-56 rounded-md border border-stone-300 px-2 py-1 text-sm"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-md bg-leaf-600 px-3 py-1 text-xs font-medium text-white hover:bg-leaf-700 disabled:opacity-50"
                >
                  Save
                </button>
                <button type="button" onClick={() => setDraft(null)} className={SECONDARY}>
                  Cancel
                </button>
              </form>
            )}
            <p className="mt-0.5 text-xs text-stone-500">
              {formatDate(quiz.completed_at ?? quiz.started_at)} · {quiz.question_count} questions
              {quiz.difficulty && ` · ${quiz.difficulty}`}
              {quiz.time_taken_seconds !== null && ` · ${formatDuration(quiz.time_taken_seconds)}`}
            </p>
          </div>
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

      {confirming ? (
        <div
          key="confirm"
          role="alertdialog"
          aria-label={`Delete ${quiz.display_title}?`}
          className="motion-pop mt-3 flex flex-wrap items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2"
        >
          <p className="text-sm text-red-700">Delete this quiz? This cannot be undone.</p>
          <button
            onClick={(e) => {
              if (isRepeatClick(e)) return
              setConfirming(false)
              setKept(false)
              actions.remove()
            }}
            disabled={busy}
            className="rounded-md bg-red-800 px-3 py-1 text-xs font-semibold text-white hover:bg-red-900 disabled:opacity-50"
          >
            Yes, delete
          </button>
          <button
            autoFocus
            onClick={(e) => {
              if (isRepeatClick(e)) return
              setConfirming(false)
              setKept(true)
            }}
            className={SECONDARY}
          >
            Keep it
          </button>
        </div>
      ) : (
        <div key="actions" className="mt-3 flex flex-wrap gap-2">
          {quiz.status === 'completed' ? (
            <>
              <Link to={`/results/${quiz.id}`} className={SECONDARY}>
                Review
              </Link>
              <button
                onClick={actions.retake}
                disabled={busy}
                className="rounded-md border border-leaf-300 bg-leaf-50 px-3 py-1.5 text-xs font-medium text-leaf-800 hover:bg-leaf-100 disabled:opacity-50"
              >
                Retake
              </button>
              <Link to={quizSetupLink(quiz.topic, quiz.difficulty)} className={SECONDARY}>
                Similar quiz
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
          <button onClick={() => setDraft(quiz.title ?? '')} disabled={busy || draft !== null} className={SECONDARY}>
            Rename
          </button>
          {quiz.archived ? (
            <button onClick={actions.restore} disabled={busy} className={SECONDARY}>
              Restore
            </button>
          ) : (
            <button onClick={actions.archive} disabled={busy} className={SECONDARY}>
              Archive
            </button>
          )}
          <button
            autoFocus={kept}
            onClick={() => setConfirming(true)}
            disabled={busy}
            className="rounded-md border border-red-300 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
          >
            Delete
          </button>
        </div>
      )}
    </li>
  )
}
