import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { usePageNavigate } from '../../hooks/usePageNavigate'
import { formatDate } from '../../lib/format'
import { getMistakes, practiceMistakes } from '../../services/mistakesApi'
import type { AnswerOption } from '../../types/Question'
import type { OpenMistake, OpenMistakesResponse } from '../../types/Mistakes'
import { LoadError } from '../../components/ui/LoadError'
import { PageHeader } from '../../components/ui/PageHeader'

const PRACTICE_SIZE = 10

interface Loaded {
  topic: string
  data: OpenMistakesResponse
}

function optionText(mistake: OpenMistake, letter: AnswerOption): string {
  const q = mistake.question
  return { A: q.option_a, B: q.option_b, C: q.option_c, D: q.option_d }[letter]
}

export function Mistakes() {
  const navigate = usePageNavigate()
  const [topic, setTopic] = useState('')
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [failedTopic, setFailedTopic] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [practiceError, setPracticeError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let stale = false
    getMistakes(topic || undefined)
      .then((data) => {
        if (!stale) setLoaded({ topic, data })
      })
      .catch(() => {
        if (!stale) setFailedTopic(topic)
      })
    return () => {
      stale = true
    }
  }, [topic, attempt])

  // The list is only ever shown for the topic it was fetched for; the chips come from the latest answer of any
  // topic, so they stay on screen while a new topic loads.
  const showing = loaded?.topic === topic ? loaded.data : null
  const chips = loaded?.data.topics ?? []
  const loading = !showing && failedTopic !== topic
  const failed = failedTopic === topic && !showing

  const choose = (next: string) => {
    setFailedTopic(null)
    setPracticeError(null)
    setTopic(next)
  }

  const practise = async () => {
    setCreating(true)
    setPracticeError(null)
    try {
      const quiz = await practiceMistakes({ topic: topic || null, question_count: PRACTICE_SIZE })
      navigate(`/quiz/${quiz.id}`)
    } catch {
      setPracticeError('Could not start the practice quiz. Your mistakes are still here, so please try again.')
      setCreating(false)
    }
  }

  const items = showing?.items ?? []
  const practiceCount = Math.min(PRACTICE_SIZE, items.length)

  return (
    <div>
      <PageHeader path="/mistakes" title="Mistakes" />
      <p className="text-sm text-stone-500 mb-6">
        Questions you last got wrong. Answer one correctly in a later quiz and it leaves this list.
      </p>

      {failed && (
        <LoadError
          onRetry={() => {
            setFailedTopic(null)
            setAttempt((n) => n + 1)
          }}
        >
          Could not load your mistakes. Is the backend running?
        </LoadError>
      )}

      {chips.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2" role="group" aria-label="Filter by topic">
          <button
            onClick={() => choose('')}
            aria-pressed={topic === ''}
            className={`rounded-full border px-3 py-1 text-xs font-medium ${
              topic === '' ? 'border-leaf-600 bg-leaf-600 text-white' : 'border-stone-300 bg-white text-stone-600 hover:bg-stone-50'
            }`}
          >
            All ({loaded?.data.total ?? 0})
          </button>
          {chips.map((t) => (
            <button
              key={t.topic}
              onClick={() => choose(t.topic)}
              aria-pressed={topic === t.topic}
              className={`rounded-full border px-3 py-1 text-xs font-medium ${
                topic === t.topic
                  ? 'border-leaf-600 bg-leaf-600 text-white'
                  : 'border-stone-300 bg-white text-stone-600 hover:bg-stone-50'
              }`}
            >
              {t.topic} ({t.count})
            </button>
          ))}
        </div>
      )}

      {practiceError && (
        <p role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {practiceError}
        </p>
      )}

      {loading && <p className="text-stone-500">Loading your mistakes…</p>}

      {showing && items.length === 0 && (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-10 text-center">
          <p className="font-medium text-stone-800">
            {topic ? `No open mistakes in ${topic}.` : 'Nothing to review. Nicely done.'}
          </p>
          <p className="mt-1 text-sm text-stone-500">
            Questions you get wrong in a quiz land here until you answer them correctly.
          </p>
          <Link
            to="/quiz/setup"
            className="mt-4 inline-block rounded-md bg-leaf-600 px-4 py-2 text-sm font-medium text-white hover:bg-leaf-700"
          >
            Take a quiz
          </Link>
        </div>
      )}

      {items.length > 0 && (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-leaf-200 bg-leaf-50 p-4">
            <p className="text-sm text-stone-700">
              {items.length === 1 ? '1 question' : `${items.length} questions`} to review
              {topic && ` in ${topic}`}.
            </p>
            <button
              onClick={practise}
              disabled={creating}
              className="rounded-md bg-leaf-600 px-4 py-2 text-sm font-medium text-white hover:bg-leaf-700 disabled:opacity-50"
            >
              {creating ? 'Starting…' : `Practice ${practiceCount} ${practiceCount === 1 ? 'question' : 'questions'}`}
            </button>
          </div>

          <ul className="motion-stagger space-y-4">
            {items.map((mistake) => (
              <li key={mistake.question.id} className="rounded-xl border border-stone-200 bg-white p-5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                  <span className="rounded-full bg-stone-100 px-2 py-0.5">{mistake.question.topic}</span>
                  <span>{mistake.question.difficulty}</span>
                  <span>·</span>
                  <span>
                    {mistake.times_wrong === 1 ? 'Wrong once' : `Wrong ${mistake.times_wrong} times`}
                    {mistake.last_wrong_at && `, last on ${formatDate(mistake.last_wrong_at)}`}
                  </span>
                </div>
                <p className="mt-2 font-medium text-stone-900">{mistake.question.question_text}</p>

                <div className="mt-3 space-y-1 text-sm">
                  {mistake.last_selected_answer ? (
                    <p className="text-red-700">
                      <span className="font-semibold">Your last answer:</span> {mistake.last_selected_answer}.{' '}
                      {optionText(mistake, mistake.last_selected_answer)}
                    </p>
                  ) : (
                    <p className="italic text-stone-500">You left this one blank last time.</p>
                  )}
                  <p className="text-emerald-700">
                    <span className="font-semibold">Correct answer:</span> {mistake.question.correct_answer}.{' '}
                    {optionText(mistake, mistake.question.correct_answer)}
                  </p>
                </div>

                <p className="mt-3 text-sm text-stone-600">{mistake.question.explanation}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
