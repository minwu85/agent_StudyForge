import type { ReactNode } from 'react'

/** Something that could not be loaded, said the same way everywhere, with a way to ask again. */
export function LoadError({
  children,
  onRetry,
  className = 'mb-4',
}: {
  children: ReactNode
  onRetry: () => void
  className?: string
}) {
  return (
    <div role="alert" className={`rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 ${className}`}>
      {children}{' '}
      <button type="button" onClick={onRetry} className="font-semibold underline">
        Try again
      </button>
    </div>
  )
}
