import { useState } from 'react'
import { Link } from 'react-router-dom'
import { usePageNavigate } from '../../hooks/usePageNavigate'
import { LevelBadge } from '../../components/skills/LevelBadge'
import { PageHeader } from '../../components/ui/PageHeader'
import { messageFrom, statusOf } from '../../lib/apiError'
import { answerPlacement, skipPlacement, startPlacement } from '../../services/skillApi'
import type { AnswerOption } from '../../types/Question'
import type { PlacementState } from '../../types/Skill'

const OPTIONS: AnswerOption[] = ['A', 'B', 'C', 'D']

export function Placement() {
  const navigate = usePageNavigate()
  const [state, setState] = useState<PlacementState | null>(null)
  const [picked, setPicked] = useState<AnswerOption | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function begin() {
    setBusy(true)
    setError(null)
    try {
      setState(await startPlacement())
    } catch (problem) {
      setError(messageFrom(problem, 'Could not start the placement quiz. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  async function skip() {
    setBusy(true)
    setError(null)
    try {
      await skipPlacement()
      navigate('/')
    } catch (problem) {
      setError(messageFrom(problem, 'Could not save that. Try again.'))
      setBusy(false)
    }
  }

  async function submit() {
    if (!state || !state.question || picked === null) return
    setBusy(true)
    setError(null)
    try {
      setState(await answerPlacement(state.id, { question_id: state.question.id, selected_answer: picked }))
      setPicked(null)
    } catch (problem) {
      if (statusOf(problem) === 409) {
        // The server's question is not the one on screen (another tab answered it): show the one it expects.
        try {
          setState(await startPlacement())
          setPicked(null)
          setError('That question had already been answered, so here is the next one.')
        } catch {
          setError(messageFrom(problem, 'Could not send your answer. Try again.'))
        }
      } else {
        setError(messageFrom(problem, 'Could not send your answer. Try again.'))
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader path="/skills" title="Placement quiz" />

      {!state && (
        <section aria-label="About the placement quiz" className="rounded-2xl border border-stone-200 bg-white p-6">
          <p className="text-sm text-stone-700">
            About 8 questions, one at a time. Each one is chosen to fit how you have answered so far, and no marks are
            shown while you go. When it ends you get a starting level for topics you have not practised yet. It can
            place you up to Advanced; Expert is earned in quizzes. If you started before, you carry on where you
            stopped.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={begin}
              className="rounded-md bg-leaf-600 px-5 py-2 text-sm font-medium text-white hover:bg-leaf-700 disabled:opacity-60"
            >
              Start the placement quiz
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={skip}
              className="rounded-md border border-stone-300 px-5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-60"
            >
              Skip it
            </button>
          </div>
        </section>
      )}

      {state && state.question && (
        <section
          aria-label="Placement question"
          className="animate-rise rounded-2xl border border-stone-200 bg-white p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium text-stone-600">
              Question {state.answered + 1} of {state.total}
            </p>
            <Link to="/skills" className="text-xs font-medium text-stone-600 underline">
              Stop for now
            </Link>
          </div>
          <div
            role="progressbar"
            aria-label="Placement quiz progress"
            aria-valuemin={0}
            aria-valuemax={state.total}
            aria-valuenow={state.answered}
            className="mt-2 h-2 overflow-hidden rounded-full bg-stone-100"
          >
            <div
              style={{ width: `${(state.answered / state.total) * 100}%` }}
              className="h-full rounded-full bg-leaf-600 transition-[width] duration-500"
            />
          </div>

          <fieldset key={state.question.id} className="mt-5">
            <legend className="text-base font-semibold text-stone-900">{state.question.question_text}</legend>
            <div className="mt-3 space-y-2">
              {OPTIONS.map((option) => {
                const text = state.question?.[`option_${option.toLowerCase()}` as 'option_a']
                return (
                  <label
                    key={option}
                    className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm text-stone-800 transition ${
                      picked === option ? 'border-leaf-600 bg-leaf-50' : 'border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="placement-answer"
                      value={option}
                      checked={picked === option}
                      onChange={() => setPicked(option)}
                      className="mt-0.5"
                    />
                    <span>
                      <span className="font-semibold">{option}.</span> {text}
                    </span>
                  </label>
                )
              })}
            </div>
          </fieldset>

          <button
            type="button"
            disabled={busy || picked === null}
            onClick={submit}
            className="mt-5 rounded-md bg-leaf-600 px-5 py-2 text-sm font-medium text-white hover:bg-leaf-700 disabled:opacity-60"
          >
            {state.answered + 1 === state.total ? 'Finish' : 'Next question'}
          </button>
        </section>
      )}

      {state && !state.question && state.result && (
        <section
          aria-label="Placement result"
          className="animate-rise rounded-2xl border border-stone-200 bg-white p-6"
        >
          <h2 className="text-lg font-semibold text-stone-900">Your starting level</h2>
          <div className="mt-3">
            <LevelBadge level={state.result.level} name={state.result.level_name} />
          </div>
          <p className="mt-3 text-sm text-stone-700">
            You got {state.result.correct} of {state.result.answered} right. Topics you have not practised yet start at
            this level, and it will move as you answer quiz questions.
          </p>
          <table className="mt-4 w-full text-left text-sm">
            <caption className="sr-only">Answers by topic</caption>
            <thead>
              <tr className="text-xs text-stone-500">
                <th scope="col" className="py-1 font-medium">
                  Topic
                </th>
                <th scope="col" className="py-1 font-medium">
                  Right
                </th>
              </tr>
            </thead>
            <tbody>
              {state.result.topics.map((topic) => (
                <tr key={topic.topic} className="border-t border-stone-100">
                  <td className="py-1.5 text-stone-800">{topic.topic}</td>
                  <td className="py-1.5 text-stone-700">
                    {topic.correct} of {topic.answered}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link
              to="/skills"
              className="rounded-md bg-leaf-600 px-4 py-2 text-sm font-medium text-white hover:bg-leaf-700"
            >
              See my levels
            </Link>
            <Link
              to="/quiz/setup"
              className="rounded-md border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              Start a quiz
            </Link>
          </div>
        </section>
      )}

      {error && (
        <p role="alert" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {error}
          {error.startsWith('There are no questions') && (
            <>
              {' '}
              <Link to="/documents" className="font-medium underline">
                Add a document
              </Link>
              .
            </>
          )}
        </p>
      )}
    </div>
  )
}
