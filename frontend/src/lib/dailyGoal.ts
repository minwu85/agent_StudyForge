/**
 * The daily quiz goal. It belongs to the account (0.25.0), so the server can say when it is reached. Before that it was
 * kept in the browser: a goal found there is carried over once, the first time the account has none of its own.
 */
import { getDailyGoal, saveDailyGoal } from '../services/preferenceApi'

export const GOAL_KEY = 'studyforge.dailyGoal'
export const DEFAULT_GOAL = 1
export const MIN_GOAL = 1
export const MAX_GOAL = 10

export function clampGoal(value: number): number {
  return Math.max(MIN_GOAL, Math.min(MAX_GOAL, Math.round(value)))
}

/** The goal an earlier version left in this browser, or null when there is nothing sensible (or storage is blocked). */
export function storedGoal(): number | null {
  try {
    const raw = window.localStorage.getItem(GOAL_KEY)
    if (raw === null) return null
    const parsed = Number(raw)
    return Number.isFinite(parsed) ? clampGoal(parsed) : null
  } catch {
    return null
  }
}

function forgetStoredGoal(): void {
  try {
    window.localStorage.removeItem(GOAL_KEY)
  } catch {
    // Nothing to forget if storage is blocked.
  }
}

let queue: Promise<unknown> = Promise.resolve() // the saves still on their way

export async function loadGoal(): Promise<number> {
  await queue.catch(() => undefined) // a read must not overtake a change made on the page just left
  const { daily_goal } = await getDailyGoal()
  if (daily_goal !== null) {
    forgetStoredGoal()
    return daily_goal
  }
  const old = storedGoal()
  if (old === null) return DEFAULT_GOAL
  try {
    await saveDailyGoal(old)
    forgetStoredGoal()
  } catch {
    // It stays in the browser and is carried over next time.
  }
  return old
}

/** One save at a time, in the order they were asked for, so quick clicks cannot leave the server with an older value. */
export function saveGoal(goal: number): Promise<void> {
  const next = queue
    .catch(() => undefined)
    .then(() => saveDailyGoal(goal))
    .then(() => undefined)
  queue = next
  return next
}
