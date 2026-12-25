import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as preferenceApi from '../services/preferenceApi'
import { deferred } from '../test/deferred'
import { clampGoal, DEFAULT_GOAL, GOAL_KEY, loadGoal, MAX_GOAL, MIN_GOAL, saveGoal, storedGoal } from './dailyGoal'

vi.mock('../services/preferenceApi', () => ({ getDailyGoal: vi.fn(), saveDailyGoal: vi.fn() }))
const getDailyGoal = vi.mocked(preferenceApi.getDailyGoal)
const saveDailyGoal = vi.mocked(preferenceApi.saveDailyGoal)

beforeEach(() => {
  window.localStorage.clear()
  getDailyGoal.mockReset().mockResolvedValue({ daily_goal: null })
  saveDailyGoal.mockReset().mockImplementation(async (goal) => ({ daily_goal: goal }))
})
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

describe('storedGoal: what an earlier version left in the browser', () => {
  it('is nothing when nothing sensible is there', () => {
    expect(storedGoal()).toBeNull()
    window.localStorage.setItem(GOAL_KEY, 'lots')
    expect(storedGoal()).toBeNull()
  })

  it('reads it, pulled back into range', () => {
    window.localStorage.setItem(GOAL_KEY, '4')
    expect(storedGoal()).toBe(4)
    window.localStorage.setItem(GOAL_KEY, '500')
    expect(storedGoal()).toBe(MAX_GOAL)
  })

  it('is nothing when storage cannot be read', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(storedGoal()).toBeNull()
  })
})

describe('loadGoal', () => {
  it("uses the account's goal and forgets the browser's", async () => {
    getDailyGoal.mockResolvedValue({ daily_goal: 3 })
    window.localStorage.setItem(GOAL_KEY, '7')

    expect(await loadGoal()).toBe(3)
    expect(window.localStorage.getItem(GOAL_KEY)).toBeNull()
    expect(saveDailyGoal).not.toHaveBeenCalled()
  })

  it('carries the browser goal over to an account that has none', async () => {
    window.localStorage.setItem(GOAL_KEY, '7')

    expect(await loadGoal()).toBe(7)
    expect(saveDailyGoal).toHaveBeenCalledWith(7)
    expect(window.localStorage.getItem(GOAL_KEY)).toBeNull()
  })

  it('keeps the browser goal for next time when carrying it over fails', async () => {
    window.localStorage.setItem(GOAL_KEY, '7')
    saveDailyGoal.mockRejectedValue(new Error('offline'))

    expect(await loadGoal()).toBe(7)
    expect(window.localStorage.getItem(GOAL_KEY)).toBe('7')
  })

  it('is the standard goal, without saving anything, when neither has one', async () => {
    expect(await loadGoal()).toBe(DEFAULT_GOAL)
    expect(saveDailyGoal).not.toHaveBeenCalled()
  })
})

describe('saveGoal', () => {
  it('sends one change at a time, in the order they were made, even after one fails', async () => {
    const first = deferred<{ daily_goal: number }>()
    saveDailyGoal.mockReturnValueOnce(first.promise).mockRejectedValueOnce(new Error('offline'))

    const results = [saveGoal(2), saveGoal(3), saveGoal(4)].map((p) => p.then(() => 'saved', () => 'failed'))
    await vi.waitFor(() => expect(saveDailyGoal).toHaveBeenCalledTimes(1))
    first.resolve({ daily_goal: 2 })

    expect(await Promise.all(results)).toEqual(['saved', 'failed', 'saved'])
    expect(saveDailyGoal.mock.calls).toEqual([[2], [3], [4]])
  })

  it('is finished before the goal is read again, so the next page cannot show the old one', async () => {
    const saving = deferred<{ daily_goal: number }>()
    saveDailyGoal.mockReturnValueOnce(saving.promise)
    getDailyGoal.mockResolvedValue({ daily_goal: 5 })
    const saved = saveGoal(5)

    const loaded = loadGoal()
    await new Promise((done) => setTimeout(done))
    expect(getDailyGoal).not.toHaveBeenCalled()
    saving.resolve({ daily_goal: 5 })

    expect(await loaded).toBe(5)
    await saved
  })
})
