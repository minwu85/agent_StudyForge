import { Link } from 'react-router-dom'
import { ScoreTrendChart } from '../../components/progress/ScoreTrendChart'
import { TopicAccuracyBars } from '../../components/progress/TopicAccuracyBars'
import { getMemoryProfile } from '../../services/memoryApi'
import { getProgress } from '../../services/progressApi'
import { useLoad } from '../../lib/useLoad'
import { LoadError } from '../../components/ui/LoadError'
import { PageHeader } from '../../components/ui/PageHeader'

export function Progress() {
  const progress = useLoad(getProgress)
  // The learning memory is a bonus: without it the page shows the rest and says nothing.
  const learning = useLoad(getMemoryProfile)
  const summary = progress.data
  const memory = learning.data

  // The heading stays in every state, so a screen reader always has a level-1 heading to land on.
  if (!summary) {
    return (
      <div>
        <PageHeader path="/progress" title="Progress" className="mb-6" />
        {progress.failure ? (
          <LoadError
            onRetry={() => {
              progress.retry()
              learning.retry()
            }}
          >
            Could not load progress. Is the backend running?
          </LoadError>
        ) : (
          <p className="text-stone-500">Loading progress…</p>
        )}
      </div>
    )
  }

  return (
    <div>
      <PageHeader path="/progress" title="Progress" className="mb-6" />

      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="rounded-xl border border-stone-200 bg-white p-5">
          <p className="text-sm text-stone-500">Quizzes completed</p>
          <p className="mt-1 text-3xl font-bold text-stone-900">{summary.total_quizzes}</p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-5">
          <p className="text-sm text-stone-500">Average score</p>
          {/* No quizzes is not a score of nought. */}
          <p className="mt-1 text-3xl font-bold text-leaf-700">
            {summary.total_quizzes > 0 ? `${summary.average_score_percentage}%` : '—'}
          </p>
        </div>
      </div>

      {summary.total_quizzes === 0 && (
        <p className="mb-6 text-sm text-stone-600">
          Your scores appear here once you have finished a quiz.{' '}
          <Link to="/quiz/setup" className="font-semibold text-leaf-700 underline">
            Take a quiz
          </Link>
        </p>
      )}

      <div className="rounded-xl border border-stone-200 bg-white p-5 mb-6">
        <h2 className="text-sm font-semibold text-stone-700 mb-3">Score over time</h2>
        <ScoreTrendChart points={summary.score_trend} />
      </div>

      <div className="rounded-xl border border-stone-200 bg-white p-5 mb-6">
        <h2 className="text-sm font-semibold text-stone-700 mb-3">Accuracy by topic</h2>
        <TopicAccuracyBars data={summary.topic_accuracy} />
      </div>

      {memory && (memory.weak_topics.length > 0 || memory.strong_topics.length > 0) && (
        <div className="rounded-xl border border-leaf-200 bg-leaf-50 p-5 mb-6">
          <h2 className="text-sm font-semibold text-leaf-800 mb-1">Learning memory</h2>
          <p className="text-xs text-stone-600 mb-4">
            Built from every completed quiz — no LLM involved, just tracked accuracy per topic
            (roadmap section 8).
          </p>

          {memory.recommendation && (
            <div className="mb-4 rounded-lg bg-white border border-leaf-200 p-3 flex items-center justify-between gap-3">
              <p className="text-sm text-stone-800">{memory.recommendation}</p>
              <Link
                to={`/quiz/setup?topic=${encodeURIComponent(memory.weak_topics[0].topic)}&difficulty=${memory.weak_topics[0].recommended_difficulty}`}
                className="shrink-0 rounded-md bg-leaf-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-leaf-700"
              >
                Practice this topic
              </Link>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {memory.weak_topics.length > 0 && (
              <div>
                <h3 className="text-xs font-medium text-stone-500 mb-2">Weak topics</h3>
                <ul className="space-y-1">
                  {memory.weak_topics.map((t) => (
                    <li key={t.topic} className="flex justify-between text-sm text-stone-800">
                      <span>{t.topic}</span>
                      <span className="text-red-600 font-medium">{t.accuracy_percentage}%</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {memory.strong_topics.length > 0 && (
              <div>
                <h3 className="text-xs font-medium text-stone-500 mb-2">Strong topics</h3>
                <ul className="space-y-1">
                  {memory.strong_topics.map((t) => (
                    <li key={t.topic} className="flex justify-between text-sm text-stone-800">
                      <span>{t.topic}</span>
                      <span className="text-emerald-700 font-medium">{t.accuracy_percentage}%</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {memory && memory.recent_mistakes.length > 0 && (
        <div className="rounded-xl border border-stone-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-stone-700 mb-3">Recent mistakes</h2>
          <ul className="space-y-2">
            {memory.recent_mistakes.map((m, i) => (
              <li key={i} className="text-sm text-stone-700 border-b border-stone-100 last:border-0 pb-2 last:pb-0">
                <span className="text-stone-500 mr-2">{m.topic}</span>
                {m.question_text}
                <span className="ml-2 text-stone-500">
                  (picked {m.selected_answer ?? '—'}, correct was {m.correct_answer})
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
