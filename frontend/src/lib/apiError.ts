import { isAxiosError } from 'axios'

/**
 * The words to show for a failed request: the server's own message when it sent one, the first problem when FastAPI
 * sent a list of them (its "Value error, " prefix removed), and `fallback` when there was no answer at all.
 */
export function messageFrom(error: unknown, fallback: string): string {
  if (!isAxiosError(error)) return fallback
  const detail: unknown = error.response?.data?.detail
  if (typeof detail === 'string' && detail) return detail
  if (Array.isArray(detail) && typeof detail[0]?.msg === 'string') return detail[0].msg.replace(/^Value error, /, '')
  return fallback
}

/** The HTTP status of a failed request, or null when it never got an answer. */
export function statusOf(error: unknown): number | null {
  return isAxiosError(error) ? (error.response?.status ?? null) : null
}
