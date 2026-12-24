import type { CSSProperties } from 'react'

const COLOURS = ['bg-amber-400', 'bg-leaf-500', 'bg-emerald-500', 'bg-sky-600', 'bg-rose-600', 'bg-violet-600']

const PIECES = Array.from({ length: 12 }, (_, i) => {
  const angle = (i / 12) * 2 * Math.PI
  const distance = 34 + (i % 3) * 8
  return { x: Math.round(Math.cos(angle) * distance), y: Math.round(Math.sin(angle) * distance), colour: COLOURS[i % COLOURS.length] }
})

/** A small one-off burst of dots from the middle of its parent (which must be `relative`). Decoration only. */
export function Burst() {
  return (
    <span aria-hidden="true" data-testid="burst" className="pointer-events-none absolute left-1/2 top-1/2">
      {PIECES.map((piece, i) => (
        <span
          key={i}
          className={`motion-burst absolute -ml-[3px] -mt-[3px] h-1.5 w-1.5 rounded-full ${piece.colour}`}
          style={{ '--burst-x': `${piece.x}px`, '--burst-y': `${piece.y}px` } as CSSProperties}
        />
      ))}
    </span>
  )
}
