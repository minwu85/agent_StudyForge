import { describe, expect, it } from 'vitest'
import { formatDate, formatDuration, greeting, quizSetupLink, scoreBand } from './format'

describe('scoreBand', () => {
  it.each([
    [100, 'strong'],
    [70, 'strong'],
    [69.9, 'ok'],
    [40, 'ok'],
    [39.9, 'weak'],
    [0, 'weak'],
  ])('%s is %s', (value, band) => {
    expect(scoreBand(value)).toBe(band)
  })
})

describe('formatDuration', () => {
  it.each([
    [null, '—'],
    [-5, '—'],
    [0, '0s'],
    [45, '45s'],
    [60, '1 min'],
    [125, '2 min 5s'],
    [600, '10 min'],
  ])('%s is %s', (seconds, text) => {
    expect(formatDuration(seconds)).toBe(text)
  })
})

describe('formatDate', () => {
  it('shows a dash for nothing or nonsense', () => {
    expect(formatDate(null)).toBe('—')
    expect(formatDate('not a date')).toBe('—')
  })

  it('includes the year', () => {
    expect(formatDate('2026-12-02T12:00:00Z')).toContain('2026')
  })
})

describe('greeting', () => {
  it.each([
    [2, 'Still up?'],
    [5, 'Good morning'],
    [11, 'Good morning'],
    [12, 'Good afternoon'],
    [17, 'Good afternoon'],
    [18, 'Good evening'],
    [23, 'Good evening'],
  ])('at %s: %s', (hour, text) => {
    expect(greeting(hour)).toBe(text)
  })
})

describe('quizSetupLink', () => {
  it('is the plain page with nothing to pre-fill', () => {
    expect(quizSetupLink(null, null)).toBe('/quiz/setup')
  })

  it('encodes a topic with spaces and symbols', () => {
    expect(quizSetupLink('Data & Structures', 'easy')).toBe('/quiz/setup?topic=Data+%26+Structures&difficulty=easy')
  })

  it('can pre-fill only a difficulty', () => {
    expect(quizSetupLink(null, 'hard')).toBe('/quiz/setup?difficulty=hard')
  })
})
