import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { LoadError } from '../ui/LoadError'

/**
 * A quiz or its results that cannot be shown: a heading, why, and a way on. A quiz that is not there (or is somebody
 * else's) is not asked for again.
 */
export function QuizProblem({
  title,
  missing,
  onRetry,
  children,
}: {
  title: string
  missing: boolean
  onRetry: () => void
  children: ReactNode
}) {
  return (
    <div className="max-w-xl">
      <h1 className="mb-4 text-2xl font-bold text-stone-900">{title}</h1>
      {missing ? (
        <p role="alert" className="mb-4 text-sm text-stone-600">
          There is no quiz with that number among yours. It may have been deleted.
        </p>
      ) : (
        <LoadError onRetry={onRetry}>{children}</LoadError>
      )}
      <Link to="/history" className="text-sm font-semibold text-leaf-700 underline">
        See all your quizzes
      </Link>
    </div>
  )
}
