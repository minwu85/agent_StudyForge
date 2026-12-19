import { describe, expect, it } from 'vitest'
import { classColours, contrastNeeded } from './classScan'
import { classColour, contrast, parseColour, tokenColour, type Rgb, type Theme } from './colour'

/**
 * Finds every class string in the app that sets a text colour, works out the background it sits on, and checks the
 * WCAG contrast in the light and the dark theme. A class string with no background of its own is checked against the
 * two surfaces it can land on: a white card and the page.
 */

// Every source file's text (components and the .ts files that hold class strings, like ui/accents.ts), without the
// tests and the test helpers.
const SOURCES = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.{ts,tsx}', '!../test/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

interface Use {
  file: string
  text: string
  bg: string | null
  large: boolean
}

function collectUses(): Use[] {
  const uses: Use[] = []
  for (const [path, source] of Object.entries(SOURCES)) {
    for (const literal of source.matchAll(/(["'`])((?:(?!\1)[^\n])*?)\1/g)) {
      const colours = classColours(literal[2])
      if (!colours) continue
      uses.push({ file: path.replace('../', ''), ...colours })
    }
  }
  return uses
}

const USES = collectUses()

function colourOf(token: string, theme: Theme, kind: 'text' | 'bg'): Rgb | null {
  return classColour(`${kind}-${token}`, theme) ?? tokenColour(token, theme)
}

interface Failure {
  theme: Theme
  pair: string
  ratio: number
  needed: number
  where: string[]
}

function failures(theme: Theme): Failure[] {
  const found = new Map<string, Failure>()
  for (const use of USES) {
    const fg = colourOf(use.text, theme, 'text')
    if (!fg) continue
    const backgrounds = use.bg ? [use.bg] : ['white', 'stone-50']
    // White text with no background of its own sits on something coloured we cannot see here; skip it.
    if (!use.bg && use.text === 'white') continue
    for (const bgToken of backgrounds) {
      const bg = colourOf(bgToken, theme, 'bg')
      if (!bg) continue
      const needed = contrastNeeded(use.large)
      const ratio = contrast(fg, bg)
      if (ratio >= needed) continue
      const pair = `text-${use.text} on bg-${bgToken}`
      const entry = found.get(pair) ?? { theme, pair, ratio, needed, where: [] }
      if (!entry.where.includes(use.file)) entry.where.push(use.file)
      found.set(pair, entry)
    }
  }
  return [...found.values()].sort((a, b) => a.ratio - b.ratio)
}

const describeFailure = (f: Failure) => `${f.pair}: ${f.ratio.toFixed(2)}:1 (needs ${f.needed}) in ${f.where.join(', ')}`

describe('colour maths', () => {
  it('knows the extremes: black on white is 21:1 and a colour on itself is 1:1', () => {
    expect(contrast(parseColour('#000'), parseColour('#fff'))).toBeCloseTo(21, 5)
    expect(contrast(parseColour('#4f7838'), parseColour('#4f7838'))).toBeCloseTo(1, 5)
  })

  it('matches two published WCAG reference values: #777 on white is 4.48:1 and #767676 on white is 4.54:1', () => {
    const white = parseColour('#fff')
    expect(contrast(parseColour('#777'), white)).toBeCloseTo(4.48, 2)
    expect(contrast(parseColour('#767676'), white)).toBeCloseTo(4.54, 2)
  })

  it('weights the channels as WCAG does: pure red on white is 4:1, pure blue on white 8.59:1, and #333 on white 12.63:1', () => {
    const white = parseColour('#fff')
    expect(contrast(parseColour('#f00'), white)).toBeCloseTo(4, 1)
    expect(contrast(parseColour('#00f'), white)).toBeCloseTo(8.59, 1)
    expect(contrast(parseColour('#333'), white)).toBeCloseTo(12.63, 1)
  })

  it('reads Tailwind\'s oklch colours: white is white and stone-900 is nearly black', () => {
    const white = tokenColour('white', 'light') as Rgb
    expect(white.map((c) => Math.round(c * 255))).toEqual([255, 255, 255])
    const dark = tokenColour('stone-900', 'light') as Rgb
    expect(Math.max(...dark)).toBeLessThan(0.15)
  })

  it('sees the dark theme: stone-900 is light there, and bg-white is a dark surface', () => {
    expect(Math.min(...(tokenColour('stone-900', 'dark') as Rgb))).toBeGreaterThan(0.9)
    expect(Math.max(...(classColour('bg-white', 'dark') as Rgb))).toBeLessThan(0.15)
    expect(Math.max(...(classColour('bg-white', 'light') as Rgb))).toBe(1)
  })

  it('found the colour classes in the app (so the checks below are not vacuous)', () => {
    expect(USES.length).toBeGreaterThan(150)
    expect(USES.some((u) => u.text === 'stone-500')).toBe(true)
  })
})

describe('text contrast (WCAG AA, 4.5:1; 3:1 for large text)', () => {
  it.each<Theme>(['light', 'dark'])('every text colour is readable on its background in the %s theme', (theme) => {
    expect(failures(theme).map(describeFailure)).toEqual([])
  })
})
