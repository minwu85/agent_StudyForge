import type { DayActivity } from '../../types/Dashboard'

function shade(quizzes: number): string {
  if (quizzes === 0) return 'bg-stone-100'
  if (quizzes === 1) return 'bg-leaf-300'
  if (quizzes === 2) return 'bg-leaf-500'
  return 'bg-leaf-700'
}

function label(day: DayActivity): string {
  const date = new Date(`${day.date}T00:00:00`)
  const text = Number.isNaN(date.getTime())
    ? day.date
    : date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
  const count = day.quizzes === 1 ? '1 quiz' : `${day.quizzes} quizzes`
  return `${text}: ${day.quizzes === 0 ? 'no quizzes' : count}`
}

/** One square per day, oldest first. The darker the square, the more quizzes were finished that day. */
export function ActivityStrip({ days }: { days: DayActivity[] }) {
  return (
    <ul className="flex gap-1.5" aria-label="Quizzes finished in the last two weeks">
      {days.map((day) => (
        <li
          key={day.date}
          title={label(day)}
          aria-label={label(day)}
          className={`h-7 flex-1 rounded-md ${shade(day.quizzes)}`}
        />
      ))}
    </ul>
  )
}
