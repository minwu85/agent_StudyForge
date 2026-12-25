import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { QuizPublic } from '../types/Quiz'
import { clearDraft, openDraft, writeDraft } from './examDraft'

const quiz = (overrides: Partial<QuizPublic> = {}) =>
  ({
    id: 7,
    started_at: '2026-12-01T00:00:00Z',
    time_limit_minutes: 10,
    quiz_questions: [{ question: { id: 11 } }, { question: { id: 12 } }],
    ...overrides,
  }) as QuizPublic

const NOW = 1_000_000_000
const FRESH = { startedAt: '2026-12-01T00:00:00Z', endsAt: NOW + 600_000, answers: {}, flagged: [], index: 0 }
const SAVED = { ...FRESH, endsAt: NOW + 90_000, answers: { 11: 'B' as const }, flagged: [12], index: 1 }
const store = (value: unknown, id = 7) =>
  localStorage.setItem(`studyforge.exam.${id}`, typeof value === 'string' ? value : JSON.stringify(value))

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('openDraft', () => {
  it('starts empty, with the whole time, the first time an exam is opened', () => {
    expect(openDraft(quiz(), NOW)).toEqual(FRESH)
  })

  it('has no end time for an exam with no limit, whatever was stored', () => {
    store(SAVED)
    expect(openDraft(quiz({ time_limit_minutes: null }), NOW).endsAt).toBeNull()
  })

  it('brings back what was saved', () => {
    writeDraft(7, SAVED)
    expect(openDraft(quiz(), NOW)).toEqual(SAVED)
  })

  it('keeps an end time that has passed: that is the time having run out', () => {
    store({ ...SAVED, endsAt: NOW - 5_000 })
    expect(openDraft(quiz(), NOW).endsAt).toBe(NOW - 5_000)
  })

  it('never gives more than the whole limit from now, if the computer clock was moved back', () => {
    store({ ...SAVED, endsAt: NOW + 9_999_999 })
    expect(openDraft(quiz(), NOW).endsAt).toBe(NOW + 600_000)
  })

  it('ignores an entry left by another quiz that had the same number', () => {
    store(SAVED)
    expect(openDraft(quiz({ started_at: '2026-12-09T00:00:00Z' }), NOW)).toEqual({ ...FRESH, startedAt: '2026-12-09T00:00:00Z' })
  })

  it('keeps each quiz apart', () => {
    store(SAVED, 8)
    expect(openDraft(quiz(), NOW)).toEqual(FRESH)
  })

  it.each([['not json {'], ['null'], ['3'], ['[]']])('starts again from a damaged entry: %s', (raw) => {
    store(raw)
    expect(openDraft(quiz(), NOW)).toEqual(FRESH)
  })

  it('drops values that make no sense and keeps the rest', () => {
    store({
      startedAt: '2026-12-01T00:00:00Z',
      endsAt: 'soon',
      answers: { 11: 'E', 12: 'C', 99: 'A' },
      flagged: [11, 99, 'x'],
      index: 40,
    })
    expect(openDraft(quiz(), NOW)).toEqual({ ...FRESH, answers: { 12: 'C' }, flagged: [11], index: 1 })
  })

  it.each([[-1], [0.5], ['1']])('goes to the first question for the place %s', (index) => {
    store({ ...SAVED, index })
    expect(openDraft(quiz(), NOW).index).toBe(0)
  })

  it('copes with answers and flags that are not what they should be', () => {
    store({ ...SAVED, answers: null, flagged: 5 })
    expect(openDraft(quiz(), NOW)).toMatchObject({ answers: {}, flagged: [] })
  })
})

describe('writeDraft and clearDraft', () => {
  it('removes only the quiz asked for', () => {
    writeDraft(7, SAVED)
    writeDraft(8, SAVED)

    clearDraft(7)

    expect(localStorage.getItem('studyforge.exam.7')).toBeNull()
    expect(localStorage.getItem('studyforge.exam.8')).not.toBeNull()
  })

  it('carries on when the browser blocks storage', () => {
    const blocked = () => {
      throw new Error('blocked')
    }
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked)
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked)

    expect(openDraft(quiz(), NOW)).toEqual(FRESH)
    expect(() => writeDraft(7, SAVED)).not.toThrow()
    expect(() => clearDraft(7)).not.toThrow()
  })
})
