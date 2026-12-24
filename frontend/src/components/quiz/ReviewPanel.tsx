import { useEffect, useRef } from 'react'
import { isRepeatClick } from '../../lib/clicks'
import { trapTab } from '../../lib/focusTrap'

export interface ReviewItem {
  number: number
  answered: boolean
  flagged: boolean
}

/**
 * The last look before an exam is handed in: what is still unanswered and what was flagged, each a button that
 * jumps back to that question. It replaces the browser's confirm box, which could only say "N unanswered".
 */
export function ReviewPanel({
  items,
  submitting,
  onBack,
  onJump,
  onSubmit,
}: {
  items: ReviewItem[]
  submitting: boolean
  onBack: () => void
  onJump: (number: number) => void
  onSubmit: () => void
}) {
  const backRef = useRef<HTMLButtonElement>(null)
  const unanswered = items.filter((item) => !item.answered)
  const flagged = items.filter((item) => item.flagged)

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    backRef.current?.focus()
    return () => before?.focus?.()
  }, [])

  const jumpList = (list: ReviewItem[], label: string) => (
    <div className="mt-4">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">{label}</h3>
      <ul className="mt-2 flex flex-wrap gap-2">
        {list.map((item) => (
          <li key={item.number}>
            <button
              onClick={() => onJump(item.number)}
              aria-label={`Go to question ${item.number}`}
              className="h-8 min-w-8 rounded border border-stone-300 bg-white px-2 text-sm font-medium text-stone-700 hover:border-leaf-400 hover:bg-leaf-50"
            >
              {item.number}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )

  return (
    <div
      className="motion-fade fixed inset-0 z-40 flex items-center justify-center bg-stone-900/40 px-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) e.preventDefault() // a click on the dimmed page must not take focus away
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Review your answers"
        tabIndex={-1}
        onKeyDown={(e) => {
          trapTab(e, e.currentTarget)
          if (e.key === 'Escape') {
            e.stopPropagation()
            onBack()
          }
        }}
        className="motion-pop w-full max-w-md rounded-xl border border-stone-200 bg-white p-6 shadow-xl"
      >
        <h2 className="text-lg font-semibold text-stone-900">Ready to hand in?</h2>
        <p className="mt-1 text-sm text-stone-600">
          {items.length - unanswered.length} of {items.length} answered
          {flagged.length > 0 && `, ${flagged.length} flagged`}.
        </p>

        {unanswered.length > 0 && jumpList(unanswered, 'Unanswered')}
        {flagged.length > 0 && jumpList(flagged, 'Flagged')}
        {unanswered.length === 0 && flagged.length === 0 && (
          <p className="mt-4 text-sm text-stone-500">Every question is answered and nothing is flagged.</p>
        )}

        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button
            ref={backRef}
            onClick={(e) => !isRepeatClick(e) && onBack()}
            className="rounded-md border border-stone-300 px-4 py-2 text-sm font-medium hover:bg-stone-50"
          >
            Back to exam
          </button>
          <button
            onClick={(e) => !isRepeatClick(e) && onSubmit()}
            disabled={submitting}
            className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {submitting
              ? 'Submitting…'
              : unanswered.length > 0
                ? `Submit with ${unanswered.length} unanswered`
                : 'Submit now'}
          </button>
        </div>
      </div>
    </div>
  )
}
