import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useCourse } from '../../lib/useCourse'
import { sendAgentMessage } from '../../services/agentApi'
import type { AgentChatResponse } from '../../types/Agent'
import { CourseProblem } from '../../components/ui/CourseProblem'
import { PageHeader } from '../../components/ui/PageHeader'

const EXAMPLES = [
  'Explain how a binary heap works',
  'Quiz me with 5 hard questions',
  'Teach me about hash tables',
  'What are my weakest topics?',
]

const AGENT_LABEL: Record<string, string> = {
  study_agent: 'Study Agent',
  quiz_agent: 'Quiz Agent',
  tutor_agent: 'Tutor Agent',
  memory_profile: 'Learning memory',
  none: 'No agent',
}

interface Source {
  document_filename: string
  page_number: number | null
  similarity: number
}
interface TopicScore {
  topic: string
  accuracy_percentage: number
}

interface Exchange {
  message: string
  response: AgentChatResponse
}

function Extras({ response }: { response: AgentChatResponse }) {
  const { data, intent } = response

  if (intent === 'study') {
    const sources = (data.sources as Source[] | undefined) ?? []
    return sources.length > 0 ? (
      <ul className="mt-3 space-y-1 text-xs text-stone-500">
        {sources.map((s, i) => (
          <li key={i}>
            {s.document_filename}
            {s.page_number !== null && ` · page ${s.page_number}`} · {Math.round(s.similarity * 100)}% match
          </li>
        ))}
      </ul>
    ) : null
  }

  if (intent === 'quiz') {
    const questions = (data.questions as string[] | undefined) ?? []
    return (
      <>
        {questions.length > 0 && (
          <ul className="mt-3 list-disc list-inside space-y-1 text-sm text-stone-700">
            {questions.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        )}
        <Link to="/quiz/setup" className="mt-3 inline-block text-sm font-medium text-leaf-700 hover:underline">
          Build a quiz with these questions
        </Link>
      </>
    )
  }

  if (intent === 'tutor' && typeof data.session_id === 'number') {
    return (
      <Link to="/tutor" className="mt-3 inline-block text-sm font-medium text-leaf-700 hover:underline">
        Open the Tutor page
      </Link>
    )
  }

  if (intent === 'progress') {
    const weak = (data.weak_topics as TopicScore[] | undefined) ?? []
    const strong = (data.strong_topics as TopicScore[] | undefined) ?? []
    return (
      <>
        {(weak.length > 0 || strong.length > 0) && (
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            {weak.length > 0 && (
              <ul className="space-y-1">
                {weak.map((t) => (
                  <li key={t.topic} className="flex justify-between text-stone-700">
                    <span>{t.topic}</span>
                    <span className="font-medium text-red-600">{t.accuracy_percentage}%</span>
                  </li>
                ))}
              </ul>
            )}
            {strong.length > 0 && (
              <ul className="space-y-1">
                {strong.map((t) => (
                  <li key={t.topic} className="flex justify-between text-stone-700">
                    <span>{t.topic}</span>
                    <span className="font-medium text-emerald-700">{t.accuracy_percentage}%</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {weak.length > 0 && (
          <Link
            to={`/quiz/setup?topic=${encodeURIComponent(weak[0].topic)}`}
            className="mt-3 inline-block text-sm font-medium text-leaf-700 hover:underline"
          >
            Practice {weak[0].topic}
          </Link>
        )}
      </>
    )
  }

  return null
}

function ExchangeView({ exchange }: { exchange: Exchange }) {
  const { message, response } = exchange
  const failed = response.status === 'failed'

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <p className="max-w-[85%] rounded-lg bg-leaf-600 px-4 py-2 text-sm text-white whitespace-pre-wrap">{message}</p>
      </div>

      <div className="rounded-xl border border-stone-200 bg-white p-5">
        <span className="rounded-full bg-leaf-100 text-leaf-800 px-3 py-1 text-xs font-medium">
          {AGENT_LABEL[response.agent] ?? response.agent}
        </span>
        <p className={`mt-3 whitespace-pre-wrap ${failed ? 'text-red-600' : 'text-stone-800'}`}>{response.reply}</p>
        <Extras response={response} />

        <details className="mt-4 text-xs text-stone-500">
          <summary className="cursor-pointer hover:text-stone-800">How this was handled (run #{response.run_id})</summary>
          <ol className="mt-2 space-y-1">
            {response.steps.map((s) => (
              <li key={s.step_order} className={s.ok ? '' : 'text-red-600'}>
                {s.step_order}. <span className="font-medium">{s.kind}</span> · {s.name} · {s.duration_ms} ms
                {s.detail && <span className="text-stone-500"> · {s.detail}</span>}
              </li>
            ))}
          </ol>
        </details>
      </div>
    </div>
  )
}

export function Assistant() {
  const courseState = useCourse()
  const { course } = courseState
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [exchanges, setExchanges] = useState<Exchange[]>([])
  const [error, setError] = useState<string | null>(null)

  async function send(text: string) {
    const trimmed = text.trim()
    if (!course || !trimmed || sending) return
    setSending(true)
    setError(null)
    try {
      const response = await sendAgentMessage(trimmed, course.id)
      setExchanges((prev) => [...prev, { message: trimmed, response }])
      setMessage('')
    } catch {
      setError('Could not reach the assistant. Is the backend running?')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto">
      <PageHeader path="/assistant" title="Assistant" />
      {course && <p className="text-sm text-stone-500 mb-6">{course.name}</p>}
      <p className="text-sm text-stone-600 mb-6">
        Ask in plain words. The orchestrator works out whether you want an explanation, a quiz, a tutoring
        session or your progress, hands the request to the right agent, and shows you each step it took.
      </p>

      <CourseProblem {...courseState} />
      {error && (
        <p role="alert" className="mb-4 text-sm text-red-600">
          {error}
        </p>
      )}
      <p aria-live="polite" className="sr-only">
        {exchanges.length > 0 && !sending ? `Reply ${exchanges.length} is above the request box.` : ''}
      </p>

      {exchanges.length > 0 && (
        <div className="mb-6 space-y-6">
          {exchanges.map((exchange, i) => (
            <ExchangeView key={i} exchange={exchange} />
          ))}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault()
          void send(message)
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={1000}
          aria-label="Your request"
          placeholder="e.g. Quiz me with 5 hard questions"
          className="flex-1 rounded-md border border-stone-300 px-3 py-2"
        />
        <button
          type="submit"
          disabled={sending || !course || !message.trim()}
          className="rounded-md bg-leaf-600 px-5 py-2 text-sm font-medium text-white hover:bg-leaf-700 disabled:opacity-50"
        >
          {sending ? 'Working…' : 'Send'}
        </button>
      </form>

      <div className="mt-3 flex flex-wrap gap-2">
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            disabled={sending || !course}
            onClick={() => void send(example)}
            className="rounded-full border border-leaf-200 bg-leaf-50 px-3 py-1 text-xs text-leaf-800 hover:bg-leaf-100 disabled:opacity-50"
          >
            {example}
          </button>
        ))}
      </div>
    </div>
  )
}
