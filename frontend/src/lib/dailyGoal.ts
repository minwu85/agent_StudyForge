/** The student's daily quiz goal. It lives in this browser only: there is no account to attach it to yet. */

export const GOAL_KEY = 'studyforge.dailyGoal'
export const DEFAULT_GOAL = 1
export const MIN_GOAL = 1
export const MAX_GOAL = 10

export function clampGoal(value: number): number {
  return Math.max(MIN_GOAL, Math.min(MAX_GOAL, Math.round(value)))
}

/** The saved goal, or the default when nothing sensible is saved (or storage is blocked). */
export function readGoal(): number {
  try {
    const raw = window.localStorage.getItem(GOAL_KEY)
    if (raw === null) return DEFAULT_GOAL
    const parsed = Number(raw)
    return Number.isFinite(parsed) ? clampGoal(parsed) : DEFAULT_GOAL
  } catch {
    return DEFAULT_GOAL
  }
}

export function writeGoal(goal: number): void {
  try {
    window.localStorage.setItem(GOAL_KEY, String(clampGoal(goal)))
  } catch {
    // Storage can be full or blocked (private mode). The goal then lasts until the page is closed.
  }
}

/** Forgets the saved goal, so the default applies again. */
export function clearGoal(): void {
  try {
    window.localStorage.removeItem(GOAL_KEY)
  } catch {
    // Nothing to forget if storage is blocked.
  }
}
