import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { usePageNavigate } from '../../hooks/usePageNavigate'
import { ReviewPanel } from '../../components/quiz/ReviewPanel'
import { formatSeconds, useTimer } from '../../hooks/useTimer'
import { QuizProblem } from '../../components/quiz/QuizProblem'
import { statusOf } from '../../lib/apiError'
import { isRepeatClick } from '../../lib/clicks'
import { clearDraft, openDraft, writeDraft } from '../../lib/examDraft'
import { getQuiz, submitQuiz } from '../../services/quizApi'
import type { AnswerOption } from '../../types/Question'
import type { QuizPublic } from '../../types/Quiz'

export function Quiz() {
  const { quizId } = useParams<{ quizId: string }>()
  const navigate = usePageNavigate()

  const [quiz, setQuiz] = useState<QuizPublic | null>(null)
  const [loadError, setLoadError] = useState<'missing' | 'failed' | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<number, AnswerOption>>({})
  const [flagged, setFlagged] = useState<Set<number>>(new Set())
  const [submitting, setSubmitting] = useState(false)
  const [reviewing, setReviewing] = useState(false)
  const [endsAt, setEndsAt] = useState<number | null>(null)
  const [totalSeconds, setTotalSeconds] = useState<number | null>(null) // what was left when the page was opened
  const [timeUp, setTimeUp] = useState(false) // it had already run out then

  useEffect(() => {
    if (!quizId) return
    getQuiz(Number(quizId))
      .then((data) => {
        if (data.status === 'completed') {
          clearDraft(data.id)
          navigate(`/results/${data.id}`, { replace: true })
          return
        }
        const draft = openDraft(data, Date.now())
        const left = draft.endsAt === null ? null : Math.ceil((draft.endsAt - Date.now()) / 1000)
        setAnswers(draft.answers)
        setFlagged(new Set(draft.flagged))
        setCurrentIndex(draft.index)
        setEndsAt(draft.endsAt)
        setTimeUp(left !== null && left <= 0)
        setTotalSeconds(left !== null && left > 0 ? left : null)
        setQuiz(data)
      })
      .catch((problem) => setLoadError(statusOf(problem) === 404 ? 'missing' : 'failed'))
  }, [quizId, navigate, attempt])

  useEffect(() => {
    if (!quiz) return
    writeDraft(quiz.id, { startedAt: quiz.started_at, endsAt, answers, flagged: [...flagged], index: currentIndex })
  }, [quiz, endsAt, answers, flagged, currentIndex])

  const handleSubmit = async () => {
    if (!quiz || submitting) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      await submitQuiz(quiz.id, {
        answers: quiz.quiz_questions.map((qq) => ({
          question_id: qq.question.id,
          selected_answer: answers[qq.question.id] ?? null,
          flagged: flagged.has(qq.question.id),
        })),
      })
      clearDraft(quiz.id)
      navigate(`/results/${quiz.id}`)
    } catch {
      setSubmitError('Could not submit the quiz. Your answers are still here, so please try again.')
      setSubmitting(false)
      setReviewing(false) // close the panel so the alert behind it can be seen
    }
  }

  const secondsLeft = useTimer(totalSeconds, () => {
    void handleSubmit()
  })

  const questions = useMemo(() => quiz?.quiz_questions ?? [], [quiz])
  const current = questions[currentIndex]
  const answeredCount = Object.keys(answers).length

  const currentId = current?.question.id
  const lastIndex = questions.length - 1

  // Keyboard shortcuts: A-D answer, left/right move, F flags. They never fire while typing in a field,
  // together with Ctrl/Cmd/Alt (so browser and screen-reader shortcuts keep working), or while a dialog or menu
  // is open (the review panel, the search box, a menu): a stray letter must not change an answer behind it.
  useEffect(() => {
    if (currentId === undefined || timeUp) return // once the time is up the answers are fixed
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (document.querySelector('[aria-modal="true"], [role="menu"]')) return
      const target = e.target as HTMLElement | null
      if (target && (target.isContentEditable || ['TEXTAREA', 'SELECT'].includes(target.tagName))) return
      if (target?.tagName === 'INPUT' && (target as HTMLInputElement).type !== 'radio') return

      const key = e.key.toLowerCase()
      if (['a', 'b', 'c', 'd'].includes(key)) {
        setAnswers((prev) => ({ ...prev, [currentId]: key.toUpperCase() as AnswerOption }))
      } else if (key === 'f') {
        setFlagged((prev) => {
          const next = new Set(prev)
          if (next.has(currentId)) next.delete(currentId)
          else next.add(currentId)
          return next
        })
      } else if (e.key === 'ArrowRight') {
        setCurrentIndex((i) => Math.min(lastIndex, i + 1))
      } else if (e.key === 'ArrowLeft') {
        setCurrentIndex((i) => Math.max(0, i - 1))
      } else {
        return
      }
      e.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [currentId, lastIndex, timeUp])

  if (loadError)
    return (
      <QuizProblem
        title="Quiz"
        missing={loadError === 'missing'}
        onRetry={() => {
          setLoadError(null)
          setAttempt((n) => n + 1)
        }}
      >
        Could not load this quiz.
      </QuizProblem>
    )
  if (!quiz || !current)
    return (
      <div>
        <h1 className="sr-only">Quiz</h1>
        <p className="text-stone-500">Loading quiz…</p>
      </div>
    )

  const selectAnswer = (option: AnswerOption) => {
    setAnswers((prev) => ({ ...prev, [current.question.id]: option }))
  }

  const toggleFlag = () => {
    setFlagged((prev) => {
      const next = new Set(prev)
      if (next.has(current.question.id)) next.delete(current.question.id)
      else next.add(current.question.id)
      return next
    })
  }

  const reviewItems = questions.map((qq, i) => ({
    number: i + 1,
    answered: answers[qq.question.id] !== undefined,
    flagged: flagged.has(qq.question.id),
  }))

  const errorNotice = submitError && (
    <p role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
      {submitError}
    </p>
  )

  // Handing in counts blank answers as wrong, so coming back to a finished clock asks first instead of doing it.
  if (timeUp) {
    return (
      <div>
        <h1 className="sr-only">{quiz.topic ? `Quiz: ${quiz.topic}` : 'Quiz'}</h1>
        {errorNotice}
        <section aria-labelledby="time-up" className="rounded-lg border border-amber-200 bg-amber-50 p-6">
          <h2 id="time-up" className="text-lg font-semibold text-stone-900">
            Time ran out while you were away
          </h2>
          <p className="mt-1 text-sm text-stone-700">
            You had answered {answeredCount} of {questions.length}. Hand in to see your score.
          </p>
          <button
            onClick={(e) => !isRepeatClick(e) && void handleSubmit()}
            disabled={submitting}
            className="mt-4 rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {submitting ? 'Submitting…' : 'Hand in'}
          </button>
        </section>
      </div>
    )
  }

  const options: [AnswerOption, string][] = [
    ['A', current.question.option_a],
    ['B', current.question.option_b],
    ['C', current.question.option_c],
    ['D', current.question.option_d],
  ]

  return (
    <div>
      {/* The exam has no visible title, but screen-reader users move between pages by headings. */}
      <h1 className="sr-only">{quiz.topic ? `Quiz: ${quiz.topic}` : 'Quiz'}</h1>
      {errorNotice}
      <div className="flex items-center justify-between mb-6">
        <div className="text-sm text-stone-500">
          Question {currentIndex + 1} of {questions.length} &middot; {answeredCount} answered
          {flagged.size > 0 && <> &middot; {flagged.size} flagged</>}
        </div>
        <div className="flex items-center gap-4">
        {/* The clock is not read out as it counts; its last minute is said once. */}
        <span aria-live="polite" className="sr-only">
          {secondsLeft !== null && secondsLeft <= 60 && secondsLeft > 0 ? 'Less than a minute left' : ''}
        </span>
        {secondsLeft !== null && (
          <div
            className={`font-mono text-lg font-semibold ${secondsLeft <= 60 ? 'text-red-600' : 'text-stone-800'}`}
          >
            {formatSeconds(secondsLeft)}
          </div>
        )}
          <button
            onClick={() => setReviewing(true)}
            className="rounded-md border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            Review &amp; submit
          </button>
        </div>
      </div>

      <div
        role="progressbar"
        aria-label="Questions answered"
        aria-valuemin={0}
        aria-valuemax={questions.length}
        aria-valuenow={answeredCount}
        className="mb-4 h-1.5 overflow-hidden rounded-full bg-stone-200"
      >
        <div
          className="h-full rounded-full bg-leaf-500 transition-all"
          style={{ width: `${(100 * answeredCount) / questions.length}%` }}
        />
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {questions.map((qq, i) => {
          const isAnswered = answers[qq.question.id] !== undefined
          const isFlagged = flagged.has(qq.question.id)
          const isCurrent = i === currentIndex
          return (
            <button
              key={qq.question.id}
              onClick={() => setCurrentIndex(i)}
              // The colours and the ring say this to the eye; the name says it to everyone else.
              aria-label={`Question ${i + 1}, ${isAnswered ? 'answered' : 'not answered'}${isFlagged ? ', flagged' : ''}`}
              aria-current={isCurrent ? 'step' : undefined}
              className={`h-8 w-8 rounded text-sm font-medium border ${
                isCurrent
                  ? 'border-leaf-600 bg-leaf-600 text-white'
                  : isAnswered
                    ? 'border-leaf-300 bg-leaf-50 text-leaf-700'
                    : 'border-stone-300 bg-white text-stone-600'
              } ${isFlagged ? 'ring-2 ring-amber-400' : ''}`}
            >
              {i + 1}
            </button>
          )
        })}
      </div>

      <div className="rounded-lg border border-stone-200 bg-white p-6">
        <div className="flex items-start justify-between gap-4">
          {/* Only the words are keyed: remounting the whole card would drop focus from its buttons. */}
          <p key={current.question.id} className="motion-fade text-lg font-medium text-stone-900">
            {current.question.question_text}
          </p>
          <button
            onClick={toggleFlag}
            className={`shrink-0 rounded px-2 py-1 text-xs font-medium border ${
              flagged.has(current.question.id)
                ? 'border-amber-400 bg-amber-50 text-amber-700'
                : 'border-stone-300 text-stone-500'
            }`}
          >
            {flagged.has(current.question.id) ? 'Flagged' : 'Flag'}
          </button>
        </div>

        <div className="mt-5 space-y-2">
          {options.map(([key, text]) => (
            <label
              key={key}
              className={`flex items-center gap-3 rounded-md border px-4 py-3 cursor-pointer ${
                answers[current.question.id] === key
                  ? 'border-leaf-500 bg-leaf-50'
                  : 'border-stone-200 hover:bg-stone-50'
              }`}
            >
              <input
                type="radio"
                name={`question-${current.question.id}`}
                checked={answers[current.question.id] === key}
                onChange={() => selectAnswer(key)}
                className="accent-leaf-600"
              />
              <span className="font-medium text-stone-500">{key}.</span>
              <span>{text}</span>
            </label>
          ))}
        </div>
      </div>

      <p className="mt-4 text-xs text-stone-500">
        Keyboard: <kbd className="font-mono">A</kbd>–<kbd className="font-mono">D</kbd> answer ·{' '}
        <kbd className="font-mono">←</kbd> <kbd className="font-mono">→</kbd> move ·{' '}
        <kbd className="font-mono">F</kbd> flag
      </p>

      <div className="mt-6 flex items-center justify-between">
        <button
          onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
          disabled={currentIndex === 0}
          className="rounded-md border border-stone-300 px-4 py-2 text-sm font-medium disabled:opacity-40"
        >
          Previous
        </button>

        {currentIndex < questions.length - 1 ? (
          <button
            onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
            className="rounded-md bg-leaf-600 px-4 py-2 text-sm font-medium text-white hover:bg-leaf-700"
          >
            Next
          </button>
        ) : (
          /* Opens the panel rather than handing in: this button appears where "Next" was, under a clicking finger. */
          <button
            onClick={() => setReviewing(true)}
            disabled={submitting}
            className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {submitting ? 'Submitting…' : 'Submit Exam'}
          </button>
        )}
      </div>

      {reviewing && (
        <ReviewPanel
          items={reviewItems}
          submitting={submitting}
          onBack={() => setReviewing(false)}
          onJump={(number) => {
            setCurrentIndex(number - 1)
            setReviewing(false)
          }}
          onSubmit={() => void handleSubmit()}
        />
      )}
    </div>
  )
}
