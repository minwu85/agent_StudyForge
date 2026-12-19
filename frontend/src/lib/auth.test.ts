import { describe, expect, it } from 'vitest'
import { looksLikeEmail, safeNext } from './auth'

describe('looksLikeEmail', () => {
  it.each(['ana@example.com', '  ana@example.com  ', 'a.b+c@sub.example.org'])('accepts %j', (value) => {
    expect(looksLikeEmail(value)).toBe(true)
  })

  it.each(['', 'ana', 'ana@', '@example.com', 'ana@example', 'a na@example.com', 'a@@b.co', `${'a'.repeat(250)}@b.co`])(
    'refuses %j',
    (value) => {
      expect(looksLikeEmail(value)).toBe(false)
    },
  )
})

describe('safeNext', () => {
  it('keeps a path inside the app, with its query', () => {
    expect(safeNext('/topics')).toBe('/topics')
    expect(safeNext('/quiz/setup?topic=Databases&difficulty=easy')).toBe('/quiz/setup?topic=Databases&difficulty=easy')
  })

  it('goes Home when there is nothing to go back to', () => {
    expect(safeNext(null)).toBe('/')
    expect(safeNext('')).toBe('/')
  })

  it.each(['//evil.example', '/\\evil.example', 'https://evil.example', 'http://evil.example/x', 'javascript:alert(1)', 'topics', '/ok\nSet-Cookie: x'])(
    'refuses %j, which would send the user to another site or is not a path',
    (value) => {
      expect(safeNext(value)).toBe('/')
    },
  )
})
