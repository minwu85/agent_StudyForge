import type { Accent } from '../ui/accents'

/** The colour of each level, 1 to 5. The level is always written in words as well, so colour is never the only signal. */
export const LEVEL_ACCENTS: Record<number, Accent> = { 1: 'stone', 2: 'sky', 3: 'teal', 4: 'violet', 5: 'amber' }

export const TOP_LEVEL = 5

/** The accent for a level, falling back to stone for a number the app does not know. */
export function accentForLevel(level: number): Accent {
  return LEVEL_ACCENTS[level] ?? 'stone'
}
