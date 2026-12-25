import { isAxiosError } from 'axios'
import { useEffect, useRef, useState } from 'react'
import { formatDate } from '../../lib/format'
import { LoadError } from '../../components/ui/LoadError'
import { PageHeader } from '../../components/ui/PageHeader'
import {
  getCodingQuestion,
  getCodingQuestions,
  getCodingStatus,
  getCodingSubmissions,
  submitCode,
} from '../../services/codingApi'
import type {
  CaseResult,
  CodeSubmission,
  CodingQuestionPublic,
  CodingQuestionSummary,
  SubmissionHistoryItem,
  SubmissionStatus,
} from '../../types/Coding'

const STATUS_STYLE: Record<SubmissionStatus, string> = {
  passed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  failed: 'bg-red-50 text-red-700 border-red-200',
  error: 'bg-red-50 text-red-700 border-red-200',
  timeout: 'bg-amber-50 text-amber-700 border-amber-200',
}

const STATUS_LABEL: Record<SubmissionStatus, string> = {
  passed: 'Passed',
  failed: 'Failed',
  error: 'Error',
  timeout: 'Timed out',
}

const show = (value: unknown) => JSON.stringify(value)
const call = (name: string, args: unknown[]) => `${name}(${args.map(show).join(', ')})`

function errorText(error: unknown, fallback: string): string {
  if (isAxiosError(error) && typeof error.response?.data?.detail === 'string') return error.response.data.detail
  return fallback
}

function CaseRow({ result, functionName }: { result: CaseResult; functionName: string }) {
  if (!result.ran) {
    return (
      <li className="flex items-baseline gap-2 text-sm">
        <span className="w-14 shrink-0 font-medium text-stone-500">Not run</span>
        <span className="text-stone-500">
          {result.visible ? call(functionName, result.args ?? []) : `Hidden test ${result.index + 1}`}
        </span>
      </li>
    )
  }

  const label = result.ok ? 'Pass' : 'Fail'
  const tone = result.ok ? 'text-emerald-700' : 'text-red-600'

  if (!result.visible) {
    return (
      <li className="flex items-baseline gap-2 text-sm">
        <span className={`w-10 shrink-0 font-medium ${tone}`}>{label}</span>
        <span className="text-stone-500">Hidden test {result.index + 1}</span>
      </li>
    )
  }

  return (
    <li className="flex items-baseline gap-2 text-sm">
      <span className={`w-10 shrink-0 font-medium ${tone}`}>{label}</span>
      <span className="font-mono text-xs text-stone-700 break-all">
        {call(functionName, result.args ?? [])} {result.error ? `raised ${result.error}` : `returned ${show(result.got)}`}
        {!result.ok && !result.error && <span className="text-stone-500"> (expected {show(result.expected)})</span>}
      </span>
    </li>
  )
}

export function Coding() {
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [allowed, setAllowed] = useState(true)
  const [questions, setQuestions] = useState<CodingQuestionSummary[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [question, setQuestion] = useState<CodingQuestionPublic | null>(null)
  const [code, setCode] = useState('')
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<CodeSubmission | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [history, setHistory] = useState<SubmissionHistoryItem[] | null>(null)
  const [historyFailed, setHistoryFailed] = useState(false)

  // Responses can arrive out of order. Each selection and each run gets a number, and a response is ignored
  // if a newer one has started since (otherwise a slow reply overwrites the problem the student clicked last,
  // or a finished run shows up under a different problem).
  const selectionRef = useRef(0)
  const runRef = useRef(0)
  const historyRef = useRef(0)

  async function loadHistory(id: number) {
    const mine = ++historyRef.current
    setHistory(null)
    setHistoryFailed(false)
    try {
      const items = await getCodingSubmissions(id)
      if (mine === historyRef.current) setHistory(items)
    } catch {
      if (mine === historyRef.current) setHistoryFailed(true)
    }
  }

  async function select(id: number) {
    const mine = ++selectionRef.current
    runRef.current++ // switching problems abandons any run still in flight
    setRunning(false)
    setError(null)
    setResult(null)
    void loadHistory(id)
    try {
      const detail = await getCodingQuestion(id)
      if (mine !== selectionRef.current) return
      setQuestion(detail)
      setCode(detail.starter_code)
    } catch {
      if (mine === selectionRef.current) setError('Could not load that problem.')
    }
  }

  useEffect(() => {
    getCodingStatus()
      .then((status) => {
        setEnabled(status.enabled)
        setAllowed(status.allowed)
      })
      .catch(() => setLoadFailed(true))
    getCodingQuestions()
      .then((list) => {
        setQuestions(list)
        // Not after a problem has been opened: trying again must not replace the code being written.
        if (list.length > 0 && selectionRef.current === 0) void select(list[0].id)
      })
      .catch(() => setLoadFailed(true))
  }, [attempt])

  const retry = () => {
    setLoadFailed(false)
    setAttempt((n) => n + 1)
  }

  async function handleRun() {
    if (!question || running) return
    const mine = ++runRef.current
    setRunning(true)
    setError(null)
    try {
      const submitted = await submitCode(question.id, code)
      if (mine === runRef.current) {
        setResult(submitted)
        void loadHistory(question.id) // only while still on this problem, so it cannot replace another problem's list
      }
    } catch (err) {
      if (mine === runRef.current) setError(errorText(err, 'Could not run your code. Is the backend running?'))
    } finally {
      if (mine === runRef.current) setRunning(false)
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    // Tab indents; Shift+Tab is left alone so keyboard users can still leave the editor.
    if (e.key !== 'Tab' || e.shiftKey) return
    e.preventDefault()
    const el = e.currentTarget
    const { selectionStart, selectionEnd } = el
    setCode(code.slice(0, selectionStart) + '    ' + code.slice(selectionEnd))
    requestAnimationFrame(() => {
      el.selectionStart = el.selectionEnd = selectionStart + 4
    })
  }

  return (
    <div>
      <PageHeader path="/coding" title="Coding" />
      <p className="text-sm text-stone-600 mb-6">
        Write a Python function, run it against tests, and get feedback. Two tests are shown as examples; the
        rest are hidden so you can't just special-case them.
      </p>

      {enabled === false && (
        <div role="note" className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <p className="font-medium">Code execution is switched off.</p>
          <p className="mt-1">
            Running your code means executing it on the computer that hosts the backend, without strong isolation.
            To turn it on, set <code className="font-mono">CODE_EXECUTION_ENABLED=true</code> in{' '}
            <code className="font-mono">backend/.env</code> and restart the backend. Read the warning in
            docs/backend.md first.
          </p>
        </div>
      )}

      {enabled === true && !allowed && (
        <p role="note" className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Only an owner of this server can run code, because it runs on the server itself. You can still read the
          problems.
        </p>
      )}

      {loadFailed && <LoadError onRetry={retry}>Could not load the problems. Is the backend running?</LoadError>}
      {error && (
        <p role="alert" className="mb-4 text-sm text-red-600">
          {error}
        </p>
      )}
      {!questions && !loadFailed && <p className="text-sm text-stone-500">Loading the problems…</p>}
      {questions?.length === 0 && (
        <p className="rounded-xl border border-stone-200 bg-white p-5 text-sm text-stone-600">
          There are no coding problems on this server yet.
        </p>
      )}

      <div className="flex flex-col md:flex-row gap-6">
        <ul className="md:w-56 shrink-0 space-y-2">
          {questions?.map((q) => (
            <li key={q.id}>
              <button
                type="button"
                onClick={() => void select(q.id)}
                className={`w-full rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                  question?.id === q.id ? 'border-leaf-500 bg-leaf-50' : 'border-stone-200 bg-white hover:bg-stone-50'
                }`}
              >
                <span className="block font-medium text-stone-900">{q.title}</span>
                <span className="text-xs text-stone-500 capitalize">{q.difficulty}</span>
              </button>
            </li>
          ))}
        </ul>

        {question && (
          <div className="flex-1 min-w-0 space-y-4">
            <div className="rounded-xl border border-stone-200 bg-white p-5">
              <h2 className="font-semibold text-stone-900">{question.title}</h2>
              <p className="mt-2 text-sm text-stone-700">{question.prompt}</p>
              <p className="mt-3 text-xs font-medium text-stone-500">Examples</p>
              <ul className="mt-1 space-y-1">
                {question.examples.map((example, i) => (
                  <li key={i} className="font-mono text-xs text-stone-700 break-all">
                    {call(question.function_name, example.args)} → {show(example.expected)}
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <label htmlFor="code-editor" className="block text-xs font-medium text-stone-500 mb-1">
                Your code
              </label>
              <textarea
                id="code-editor"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onKeyDown={handleKeyDown}
                spellCheck={false}
                rows={12}
                className="w-full rounded-lg border border-stone-300 bg-stone-900 p-4 font-mono text-sm text-stone-100 focus:outline-none focus:ring-2 focus:ring-leaf-500"
              />
              <div className="mt-3 flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => void handleRun()}
                  disabled={running || enabled === false || !allowed || !code.trim()}
                  className="rounded-lg bg-leaf-600 px-5 py-2 text-sm font-medium text-white hover:bg-leaf-700 disabled:opacity-50"
                >
                  {running ? 'Running…' : 'Run tests'}
                </button>
                <button
                  type="button"
                  onClick={() => setCode(question.starter_code)}
                  className="text-xs text-stone-500 underline hover:text-stone-800"
                >
                  Reset to starter code
                </button>
                <span className="text-xs text-stone-500">Tab indents, Shift+Tab leaves the editor</span>
              </div>
            </div>

            {result && (
              <div aria-label="Latest result" role="region" className="rounded-xl border border-stone-200 bg-white p-5">
                <div className="flex items-center gap-3">
                  <span className={`rounded-full border px-3 py-1 text-xs font-medium ${STATUS_STYLE[result.status]}`}>
                    {STATUS_LABEL[result.status]}
                  </span>
                  <span className="text-sm text-stone-700">
                    {result.passed} of {result.total} tests passed
                  </span>
                  <span className="text-xs text-stone-500">{result.duration_ms} ms</span>
                </div>
                <p className="mt-3 text-sm text-stone-800">{result.feedback}</p>

                <ul className="mt-4 space-y-1.5">
                  {result.cases.map((c) => (
                    <CaseRow key={c.index} result={c} functionName={question.function_name} />
                  ))}
                </ul>

                {(result.stdout || result.stderr) && (
                  <details className="mt-4 text-xs text-stone-500">
                    <summary className="cursor-pointer hover:text-stone-800">Program output</summary>
                    <pre className="mt-2 overflow-x-auto rounded-md bg-stone-100 p-3 text-stone-700 whitespace-pre-wrap">
                      {result.stdout}
                      {result.stderr}
                    </pre>
                  </details>
                )}
              </div>
            )}

            <section aria-label="Past attempts" className="rounded-xl border border-stone-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-stone-700">Past attempts</h2>
              {historyFailed ? (
                <p role="alert" className="mt-2 text-sm text-red-600">
                  Could not load your past attempts.
                </p>
              ) : history === null ? (
                <p className="mt-2 text-sm text-stone-500">Loading attempts…</p>
              ) : history.length === 0 ? (
                <p className="mt-2 text-sm text-stone-500">No attempts yet. Run your tests and they will be listed here.</p>
              ) : (
                <ul className="mt-2 divide-y divide-stone-100">
                  {history.map((attempt) => (
                    <li key={attempt.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                      <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLE[attempt.status]}`}>
                        {STATUS_LABEL[attempt.status]}
                      </span>
                      <span className="text-stone-700">
                        {attempt.passed} of {attempt.total} tests
                      </span>
                      <span className="text-xs text-stone-500">{formatDate(attempt.created_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  )
}
