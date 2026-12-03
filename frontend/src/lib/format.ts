/** Small formatting helpers shared by the Home, History and Results pages. */

export function formatDate(iso: string | null): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

export function formatDuration(seconds: number | null): string {
  if (seconds === null || seconds < 0) return '—'
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return rest === 0 ? `${minutes} min` : `${minutes} min ${rest}s`
}

export type ScoreBand = 'strong' | 'ok' | 'weak'

/** 70 and above is strong, 40 to 69 is middling, below 40 needs work. */
export function scoreBand(percentage: number): ScoreBand {
  if (percentage >= 70) return 'strong'
  if (percentage >= 40) return 'ok'
  return 'weak'
}

export const BAND_TEXT: Record<ScoreBand, string> = {
  strong: 'text-emerald-700',
  ok: 'text-amber-700',
  weak: 'text-red-700',
}

export const BAND_PILL: Record<ScoreBand, string> = {
  strong: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ok: 'bg-amber-50 text-amber-700 border-amber-200',
  weak: 'bg-red-50 text-red-700 border-red-200',
}

/** Link to Quiz Setup pre-filled with a topic and difficulty (the page already reads these from the URL). */
export function quizSetupLink(topic: string | null, difficulty: string | null): string {
  const params = new URLSearchParams()
  if (topic) params.set('topic', topic)
  if (difficulty) params.set('difficulty', difficulty)
  const query = params.toString()
  return query ? `/quiz/setup?${query}` : '/quiz/setup'
}

export function greeting(hour: number): string {
  if (hour < 5) return 'Still up?'
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}
