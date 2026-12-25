import { LoadError } from './LoadError'

/** Why a page that works in a course cannot: the course could not be loaded, or the server has none yet. */
export function CourseProblem({ failed, missing, retry }: { failed: boolean; missing: boolean; retry: () => void }) {
  if (failed) return <LoadError onRetry={retry}>Could not load courses. Is the backend running?</LoadError>
  if (!missing) return null
  return (
    <p role="status" className="mb-4 rounded-md border border-stone-200 bg-white px-3 py-2 text-sm text-stone-600">
      No course has been set up on this server yet, so there is nothing to work with here. Whoever runs the server sets
      one up (see the README).
    </p>
  )
}
