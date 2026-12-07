import { Link, useLocation } from 'react-router-dom'

/** What a path that matches no page shows, inside the normal layout, so there is always a way back. */
export function NotFound() {
  const { pathname } = useLocation()
  return (
    <div className="max-w-xl">
      <h1 className="mb-2 text-2xl font-bold text-stone-900">Page not found</h1>
      <p className="mb-6 text-sm text-stone-600">
        There is no page at <code className="rounded bg-stone-100 px-1.5 py-0.5 text-xs text-stone-700">{pathname}</code>.
        The link may be old or mistyped.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Link to="/" className="rounded-md bg-leaf-600 px-4 py-2 text-sm font-medium text-white hover:bg-leaf-700">
          Go to Home
        </Link>
        <span className="text-sm text-stone-500">
          or press <kbd className="rounded border border-stone-300 bg-stone-50 px-1.5 py-0.5 text-xs text-stone-700">Ctrl K</kbd> to
          search every page
        </span>
      </div>
    </div>
  )
}
