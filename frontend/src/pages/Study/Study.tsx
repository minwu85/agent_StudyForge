import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useCourse } from '../../lib/useCourse'
import { askStudy } from '../../services/studyApi'
import type { StudyChatResponse } from '../../types/Study'
import { CourseProblem } from '../../components/ui/CourseProblem'
import { PageHeader } from '../../components/ui/PageHeader'

export function Study() {
  const courseState = useCourse()
  const { course } = courseState
  const [question, setQuestion] = useState('')
  const [asking, setAsking] = useState(false)
  const [response, setResponse] = useState<StudyChatResponse | null>(null)
  const [showPrompt, setShowPrompt] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleAsk(e: React.FormEvent) {
    e.preventDefault()
    if (!course || !question.trim()) return
    setAsking(true)
    setError(null)
    setShowPrompt(false)
    try {
      const result = await askStudy(question, course.id)
      setResponse(result)
    } catch {
      setError('Could not get an answer. Is the backend running?')
    } finally {
      setAsking(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto">
      <PageHeader path="/study" title="Study" />
      {course && <p className="text-sm text-stone-500 mb-6">{course.name}</p>}

      <CourseProblem {...courseState} />
      {error && (
        <p role="alert" className="mb-4 text-red-600 text-sm">
          {error}
        </p>
      )}
      {/* The answer can be long, so only its arrival is announced. */}
      <p aria-live="polite" className="sr-only">
        {response && !asking ? 'The answer is below the question.' : ''}
      </p>

      <form onSubmit={handleAsk} className="flex gap-2">
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          aria-label="Your question"
          maxLength={2000}
          placeholder="Ask a question about your uploaded material…"
          className="flex-1 rounded-md border border-stone-300 px-3 py-2"
        />
        <button
          type="submit"
          disabled={asking || !course}
          className="rounded-md bg-leaf-600 px-5 py-2 text-sm font-medium text-white hover:bg-leaf-700 disabled:opacity-50"
        >
          {asking ? 'Asking…' : 'Ask'}
        </button>
      </form>

      {response && (
        <div className="mt-6 space-y-4">
          {response.notice && (
            <div role="status" className="rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
              <p>{response.notice}</p>
              {!response.used_llm && (
                <Link to="/settings" className="mt-1 inline-block font-medium underline">
                  AI answer settings
                </Link>
              )}
            </div>
          )}

          <div className="rounded-lg border border-stone-200 bg-white p-5">
            <p className="text-stone-800 whitespace-pre-wrap">{response.answer}</p>
            {response.used_llm && (
              <p className="mt-3 text-xs text-stone-500">
                Written by {response.model} from your material
                {response.level_name && `, for your level (${response.level_name})`}. Check it against the sources.
              </p>
            )}
          </div>

          {response.sources.length > 0 && (
            <div>
              <h2 className="text-sm font-semibold text-stone-700 mb-2">Sources</h2>
              <div className="space-y-2">
                {response.sources.map((s, i) => (
                  <div key={i} className="rounded-md border border-stone-200 bg-white px-3 py-2 text-xs">
                    <div className="flex items-center justify-between text-stone-500">
                      <span>
                        {s.document_filename}
                        {s.page_number !== null && ` · page ${s.page_number}`}
                      </span>
                      <span>{Math.round(s.similarity * 100)}% match</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <button
              onClick={() => setShowPrompt((v) => !v)}
              className="text-xs text-stone-500 hover:text-stone-800 underline"
            >
              {showPrompt ? 'Hide' : 'View'} the prompt built from your passages
            </button>
            {showPrompt && (
              <pre className="mt-2 rounded-md bg-stone-900 text-stone-100 text-xs p-4 overflow-x-auto whitespace-pre-wrap">
                {response.prompt}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
