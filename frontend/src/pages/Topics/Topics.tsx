import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ScoreBadge } from '../../components/common/ScoreBadge'
import { quizSetupLink } from '../../lib/format'
import { getProgress } from '../../services/progressApi'
import { getTopicOverview } from '../../services/quizApi'
import type { Difficulty } from '../../types/Question'
import type { TopicAccuracy } from '../../types/Progress'
import type { TopicOverview } from '../../types/Topics'
import { PageHeader } from '../../components/ui/PageHeader'

const LEVELS: { level: Difficulty; label: string }[] = [
  { level: 'easy', label: 'Easy' },
  { level: 'medium', label: 'Medium' },
  { level: 'hard', label: 'Hard' },
]

/** `accuracy`: the student's record for this topic, `null` when they have not practised it, `undefined` when it is not known. */
function TopicCard({ topic, accuracy }: { topic: TopicOverview; accuracy: TopicAccuracy | null | undefined }) {
  const headingId = `topic-${topic.topic.replace(/\W+/g, '-').toLowerCase()}`
  return (
    <article aria-labelledby={headingId} className="rounded-xl border border-stone-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id={headingId} className="text-lg font-semibold text-stone-900">
            {topic.topic}
          </h2>
          <p className="text-sm text-stone-500">
            {topic.question_count} {topic.question_count === 1 ? 'question' : 'questions'}
            {topic.from_documents > 0 && <>, {topic.from_documents} made from your documents</>}
          </p>
        </div>
        {accuracy ? (
          <p className="flex items-center gap-2 text-xs text-stone-500">
            Your accuracy <ScoreBadge percentage={accuracy.accuracy_percentage} />
            <span>
              over {accuracy.attempts} {accuracy.attempts === 1 ? 'answer' : 'answers'}
            </span>
          </p>
        ) : (
          accuracy === null && <p className="text-xs text-stone-500">Not practised yet</p>
        )}
      </div>

      <ul aria-label="Questions by difficulty" className="mt-3 flex flex-wrap gap-2">
        {LEVELS.map(({ level, label }) => (
          <li
            key={level}
            className={`rounded-md border px-2.5 py-1 text-xs ${
              topic.by_difficulty[level] > 0 ? 'border-stone-300 text-stone-700' : 'border-stone-200 text-stone-500'
            }`}
          >
            {label} <span className="font-semibold">{topic.by_difficulty[level]}</span>
          </li>
        ))}
      </ul>

      {topic.weeks.length > 0 && (
        <p className="mt-3 text-sm text-stone-600">
          Taught in{' '}
          {topic.weeks.map((week) => `Week ${week.week_number}: ${week.title}`).join('; ')}
        </p>
      )}

      {topic.samples.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-stone-600 hover:text-stone-900">What it asks</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-stone-700">
            {topic.samples.map((sample) => (
              <li key={sample}>{sample}</li>
            ))}
          </ul>
        </details>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Link
          to={quizSetupLink(topic.topic, null)}
          className="rounded-md bg-leaf-600 px-4 py-2 text-sm font-medium text-white hover:bg-leaf-700"
        >
          Practice {topic.topic}
        </Link>
        {LEVELS.filter(({ level }) => topic.by_difficulty[level] > 0).map(({ level, label }) => (
          <Link
            key={level}
            to={quizSetupLink(topic.topic, level)}
            aria-label={`Practice ${topic.topic}, ${label.toLowerCase()} only`}
            className="text-sm text-leaf-700 underline hover:text-leaf-900"
          >
            {label} only
          </Link>
        ))}
      </div>
    </article>
  )
}

export function Topics() {
  const [topics, setTopics] = useState<TopicOverview[] | null>(null)
  // null until the answer arrives, and for good if it never does: then no topic claims to be unpractised.
  const [accuracy, setAccuracy] = useState<TopicAccuracy[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    getTopicOverview()
      .then(setTopics)
      .catch(() => setFailed(true))
    // Accuracy is a bonus: if it cannot be loaded the topics still show, just without it.
    getProgress()
      .then((progress) => setAccuracy(progress.topic_accuracy))
      .catch(() => undefined)
  }, [])

  return (
    <div className="max-w-3xl">
      <PageHeader path="/topics" title="Topics" />
      <p className="mb-6 text-sm text-stone-600">
        What the question bank covers, topic by topic: how many questions, how hard, which week teaches it and what it
        asks. Pick one to practise it.
      </p>

      {failed ? (
        <p role="alert" className="text-sm text-red-600">
          Could not load the topics. Is the backend running?
        </p>
      ) : topics === null ? (
        <p className="text-sm text-stone-500">Loading topics…</p>
      ) : topics.length === 0 ? (
        <p className="text-sm text-stone-600">
          There are no questions yet. <Link to="/documents" className="text-leaf-700 underline">Upload a document</Link> and
          generate some from the Quiz page.
        </p>
      ) : (
        <div className="motion-stagger space-y-4">
          {topics.map((topic) => (
            <TopicCard
              key={topic.topic}
              topic={topic}
              accuracy={accuracy === null ? undefined : (accuracy.find((a) => a.topic === topic.topic) ?? null)}
            />
          ))}
        </div>
      )}
    </div>
  )
}
