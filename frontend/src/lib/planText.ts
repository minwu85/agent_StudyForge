/** When a topic comes back, in words. */
export function dueText(days: number): string {
  if (days <= 0) return 'Due now'
  if (days === 1) return 'Tomorrow'
  return `In ${days} days`
}
