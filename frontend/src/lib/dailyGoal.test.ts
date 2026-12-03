import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clampGoal, DEFAULT_GOAL, GOAL_KEY, MAX_GOAL, MIN_GOAL, readGoal, writeGoal } from './dailyGoal'

beforeEach(() => window.localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('clampGoal', () => {
  it('allows one to ten quizzes a day', () => {
    expect([MIN_GOAL, MAX_GOAL]).toEqual([1, 10])
  })

  it('keeps the goal between the minimum and the maximum, in whole quizzes', () => {
    expect(clampGoal(0)).toBe(MIN_GOAL)
    expect(clampGoal(-4)).toBe(MIN_GOAL)
    expect(clampGoal(99)).toBe(MAX_GOAL)
    expect(clampGoal(3)).toBe(3)
    expect(clampGoal(2.6)).toBe(3)
  })
})

describe('readGoal', () => {
  it('is the default when nothing is saved', () => {
    expect(readGoal()).toBe(DEFAULT_GOAL)
  })

  it('reads what was saved', () => {
    window.localStorage.setItem(GOAL_KEY, '4')
    expect(readGoal()).toBe(4)
  })

  it('ignores a value that is not a number', () => {
    window.localStorage.setItem(GOAL_KEY, 'lots')
    expect(readGoal()).toBe(DEFAULT_GOAL)
  })

  it('pulls a saved value that is out of range back into range', () => {
    window.localStorage.setItem(GOAL_KEY, '500')
    expect(readGoal()).toBe(MAX_GOAL)
    window.localStorage.setItem(GOAL_KEY, '-3')
    expect(readGoal()).toBe(MIN_GOAL)
  })

  it('falls back to the default when storage cannot be read', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(readGoal()).toBe(DEFAULT_GOAL)
  })
})

describe('writeGoal', () => {
  it('saves the goal as a clamped number', () => {
    writeGoal(3)
    expect(window.localStorage.getItem(GOAL_KEY)).toBe('3')
    writeGoal(40)
    expect(window.localStorage.getItem(GOAL_KEY)).toBe(String(MAX_GOAL))
  })

  it('does not throw when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    expect(() => writeGoal(2)).not.toThrow()
  })
})
