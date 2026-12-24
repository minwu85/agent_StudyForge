import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * The rules of the motion system (0.23.0), checked on the stylesheet itself because jsdom runs no animation: nothing
 * moves for someone who asked for less motion, nothing keeps its last frame, only cheap properties are animated, and
 * the classes the app uses and the stylesheet defines are the same set.
 */

const CSS = readFileSync('src/index.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

const SOURCES = import.meta.glob<string>(['../**/*.tsx', '!../**/*.test.tsx'], { query: '?raw', import: 'default', eager: true })

const NO_PREFERENCE = '@media (prefers-reduced-motion: no-preference)'

interface Declaration {
  /** The selectors and at-rules around it, outermost first. */
  within: string[]
  property: string
  value: string
}

function declarations(css: string): Declaration[] {
  const found: Declaration[] = []
  const stack: string[] = []
  let buffer = ''
  const take = () => {
    const colon = buffer.indexOf(':')
    if (stack.length && colon > 0) {
      found.push({ within: [...stack], property: buffer.slice(0, colon).trim(), value: buffer.slice(colon + 1).trim() })
    }
    buffer = ''
  }
  for (const char of css) {
    if (char === '{') {
      stack.push(buffer.trim().replace(/\s+/g, ' '))
      buffer = ''
    } else if (char === '}') {
      take()
      stack.pop()
    } else if (char === ';') {
      take()
    } else buffer += char
  }
  return found
}

const ALL = declarations(CSS)
// Anything that makes something move, outside the keyframes themselves: playing one, easing a change, or shifting a box.
const moving = ALL.filter(
  (d) => /^(animation|transition$|transform|scale$|translate$)/.test(d.property) && !d.within[0].startsWith('@keyframes'),
)
const shorthand = ALL.filter((d) => d.property === 'animation')
const keyframeNames = [...CSS.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1])

const used = new Set(
  Object.values(SOURCES).flatMap((source) =>
    [...source.matchAll(/(?<![\w-])(motion-[a-z]+|animate-[a-z]+)(?![\w:-])/g)].map((m) => m[1]),
  ),
)
const defined = new Set([...CSS.matchAll(/\.(motion-[a-z]+|animate-[a-z]+)/g)].map((m) => m[1]))

describe('the motion system', () => {
  it('reads something to check', () => {
    expect(shorthand.length).toBeGreaterThan(8)
    expect(used.size).toBeGreaterThan(8)
  })

  it('moves nothing for someone who asked for less motion', () => {
    expect(moving.filter((d) => !d.within.includes(NO_PREFERENCE)).map((d) => `${d.within.join(' ')} ${d.property}`)).toEqual([])
  })

  it('also stops the transitions of utility classes for them', () => {
    const rule = ALL.find((d) => d.property === 'transition-duration')
    expect(rule?.within[0]).toBe('@media (prefers-reduced-motion: reduce)')
    expect(rule?.value).toBe('1ms !important')
  })

  it('only dims what is being pressed: a button that shrinks or shifts loses clicks near its edge', () => {
    const pressed = ALL.filter((d) => d.within.some((selector) => selector.includes(':active')))
    expect(pressed.map((d) => d.property)).toEqual(['opacity'])
    const utilities = Object.entries(SOURCES).filter(([, source]) => /active:-?(scale|translate|p[xytblr]?-|m[xytblr]?-)/.test(source))
    expect(utilities.map(([path]) => path)).toEqual([])
  })

  it('never keeps the last frame, which would trap fixed boxes inside the animated one', () => {
    expect(ALL.filter((d) => d.property.startsWith('animation') && /\b(both|forwards)\b/.test(d.value))).toEqual([])
  })

  it('animates only what is cheap and cannot shift the layout', () => {
    const inKeyframes = ALL.filter((d) => d.within[0].startsWith('@keyframes')).map((d) => d.property)
    expect([...new Set(inKeyframes)].sort()).toEqual(['opacity', 'stroke-dashoffset', 'transform'])
  })

  it('plays every keyframe it defines and defines every keyframe it plays', () => {
    const played = new Set(shorthand.map((d) => d.value.split(' ')[0]))
    expect([...played].sort()).toEqual([...keyframeNames].sort())
  })

  it('defines every motion class the app uses, and no class the app does not use', () => {
    expect([...used].sort()).toEqual([...defined].sort())
  })

  it('keeps every single animation short', () => {
    const tokens = Object.fromEntries(ALL.filter((d) => d.property.startsWith('--motion-') && d.value.endsWith('ms')).map((d) => [d.property, parseInt(d.value)]))
    expect(Object.keys(tokens).sort()).toEqual(['--motion-base', '--motion-slow'])
    for (const d of shorthand) {
      const time = d.value.match(/var\((--motion-[a-z]+)\)|(\d+)ms/)
      const ms = time?.[1] ? tokens[time[1]] : Number(time?.[2])
      expect(ms, d.value).toBeGreaterThan(0)
      expect(ms, d.value).toBeLessThanOrEqual(700)
    }
  })
})

describe('the page holding still', () => {
  it('keeps room for the scrollbar, so pages do not shift sideways', () => {
    expect(ALL.find((d) => d.property === 'scrollbar-gutter')).toMatchObject({ within: ['html'], value: 'stable' })
  })

  it('keeps a lifted card under the pointer: its hover area reaches down as far as it rose', () => {
    const lift = ALL.find((d) => d.property === 'transform' && d.within.includes('.lift:hover'))
    const rise = Number(lift?.value.match(/translateY\(-(\d+)px\)/)?.[1])
    const under = (property: string) => ALL.find((d) => d.property === property && d.within.includes('.lift:hover::after'))?.value
    expect(rise).toBeGreaterThan(0)
    expect(under('content')).toBe("''")
    expect(under('position')).toBe('absolute')
    // From the bottom of the padding box, past the 1px border, down by at least the rise.
    expect(-Number(under('inset')?.split(' ')[2]?.replace('px', ''))).toBeGreaterThanOrEqual(rise + 1)
    expect(ALL.some((d) => d.property === 'position' && d.value === 'relative' && d.within.includes('.lift'))).toBe(true)
  })
})
