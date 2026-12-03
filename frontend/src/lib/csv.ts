import type { QuizHistoryItem } from '../types/Dashboard'

/**
 * One CSV cell. Text that a spreadsheet would read as a formula (starting with = + - @ or a tab/return) gets a leading
 * apostrophe, so a topic named `=HYPERLINK(...)` opens as text, not as a formula. Quotes, commas and line breaks are
 * wrapped and escaped the standard way.
 */
export function csvCell(value: string | number | null): string {
  if (value === null) return ''
  let text = String(value)
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

const HISTORY_COLUMNS = [
  'Quiz ID',
  'Topic',
  'Difficulty',
  'Questions',
  'Status',
  'Correct',
  'Score %',
  'Started',
  'Completed',
  'Time taken (s)',
] as const

export function historyToCsv(items: QuizHistoryItem[]): string {
  const rows = items.map((quiz) => [
    quiz.id,
    quiz.topic ?? 'Mixed topics',
    quiz.difficulty,
    quiz.question_count,
    quiz.status,
    quiz.correct_count,
    quiz.score_percentage,
    quiz.started_at,
    quiz.completed_at,
    quiz.time_taken_seconds,
  ])
  return [HISTORY_COLUMNS as readonly string[], ...rows].map((row) => row.map((c) => csvCell(c)).join(',')).join('\r\n') + '\r\n'
}

/** Hands a text file to the browser's download. The byte-order mark makes Excel read it as UTF-8. */
export function downloadTextFile(filename: string, text: string, mime = 'text/csv;charset=utf-8'): void {
  const url = URL.createObjectURL(new Blob(['\uFEFF', text], { type: mime }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
