import type { CSSProperties } from 'react'
import { scoreBand } from '../../lib/format'

const STROKE: Record<'strong' | 'ok' | 'weak', string> = {
  strong: 'stroke-emerald-600',
  ok: 'stroke-amber-500',
  weak: 'stroke-red-500',
}

/** A circular gauge. The number in the middle is the real value; the ring is only decoration for it. */
export function ScoreRing({ percentage }: { percentage: number }) {
  const radius = 52
  const circumference = 2 * Math.PI * radius
  const clamped = Math.max(0, Math.min(100, percentage))

  return (
    <div className="relative mx-auto h-36 w-36">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r={radius} fill="none" strokeWidth="10" className="stroke-stone-100" />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          className={`motion-draw ${STROKE[scoreBand(clamped)]}`}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped / 100)}
          style={{ '--ring-length': circumference } as CSSProperties}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-bold text-stone-900">{percentage}%</span>
        <span className="text-xs uppercase tracking-wide text-stone-500">Your score</span>
      </div>
    </div>
  )
}
