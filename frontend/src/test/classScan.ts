/** Reads one string of Tailwind classes and says which text colour and background it sets (see contrast.test.ts). */

export interface ClassColours {
  text: string
  bg: string | null
  large: boolean
}

const COLOUR_TEXT = /^text-((?:white|black)|[a-z]+-\d{2,3})$/
const COLOUR_BG = /^bg-((?:white|black)|[a-z]+-\d{2,3})(?:\/\d+)?$/

/** Contrast WCAG asks for: 3:1 for large text, 4.5:1 for the rest. */
export function contrastNeeded(large: boolean): number {
  return large ? 3 : 4.5
}

/**
 * The last text colour and the last background colour in the string, or null when it sets no text colour. Classes with
 * a variant prefix (`hover:`, `disabled:`, `dark:`) never match, because the patterns start at `text-` or `bg-`: they
 * describe another state, not the resting one. A
 * background with an opacity (`bg-leaf-50/90`) counts as its plain colour.
 */
export function classColours(classString: string): ClassColours | null {
  const tokens = classString.split(/\s+/).filter(Boolean)
  const text = tokens.map((t) => COLOUR_TEXT.exec(t)?.[1]).filter((c): c is string => Boolean(c)).pop()
  if (!text) return null
  const bg = tokens.map((t) => COLOUR_BG.exec(t)?.[1]).filter((c): c is string => Boolean(c)).pop() ?? null
  const large = tokens.some((t) => /^text-(xl|2xl|3xl|4xl)$/.test(t))
  return { text, bg, large }
}
