import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Dark mode recolours a few green text classes one by one (index.css). `hover:text-leaf-900` is not `text-leaf-900`, so
 * the rule for the plain class does not reach it: every variant of them in use needs a rule of its own. The contrast
 * check reads only plain classes, which is how a dark-green "current page" on near-black went unnoticed (0.25.0).
 */
const CSS = readFileSync('src/index.css', 'utf8')
const SOURCES = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.*'], { query: '?raw', import: 'default', eager: true })

const recoloured = [...CSS.matchAll(/\[data-theme='dark'\] \.(text-[a-z]+-\d+)\b/g)].map((m) => m[1])
const variants = new Set(
  Object.values(SOURCES).flatMap((source) =>
    [...source.matchAll(/(?<![\w-])((?:[a-z-]+(?:\[[^\]\s]*\])?:)+(text-[a-z]+-\d+))(?![\w-])/g)]
      .filter((m) => recoloured.includes(m[2]))
      .map((m) => m[1]),
  ),
)
const escaped = (name: string) => `.${name.replace(/[[\]=:]/g, '\\$&')}`

describe('dark mode: variants of the recoloured text classes', () => {
  it('finds some to check, so the rule below is not empty', () => {
    expect([...variants]).toContain('aria-[current=page]:text-leaf-800')
  })

  it.each([...variants])('has a dark rule for %s', (name) => {
    expect(CSS).toContain(`[data-theme='dark'] ${escaped(name)}`)
  })
})
