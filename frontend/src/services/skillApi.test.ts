import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from './api'
import {
  answerPlacement,
  getSkills,
  markEventsSeen,
  setOverallLevel,
  setTopicLevel,
  skipPlacement,
  startPlacement,
} from './skillApi'

vi.mock('./api', () => ({ api: { get: vi.fn(), put: vi.fn(), post: vi.fn() } }))
const get = vi.mocked(api.get)
const put = vi.mocked(api.put)
const post = vi.mocked(api.post)

beforeEach(() => {
  for (const method of [get, put, post]) method.mockReset().mockResolvedValue({ data: { ok: true } })
})

describe('skillApi', () => {
  it('reads the levels and returns the body', async () => {
    expect(await getSkills()).toEqual({ ok: true })
    expect(get).toHaveBeenCalledWith('/skills')
  })

  it('sets a topic level, with the topic name made safe for a path', async () => {
    await setTopicLevel('Data & Algorithms/Trees 100%', 4)
    expect(put).toHaveBeenCalledWith('/skills/topics/Data%20%26%20Algorithms%2FTrees%20100%25', { level: 4 })
  })

  it('sets the overall level', async () => {
    await setOverallLevel(3)
    expect(put).toHaveBeenCalledWith('/skills/overall', { level: 3 })
  })

  it('marks level-ups as seen', async () => {
    await markEventsSeen()
    expect(post).toHaveBeenCalledWith('/skills/events/seen')
  })

  it('starts or resumes the placement quiz, answers it and skips it', async () => {
    await startPlacement()
    expect(post).toHaveBeenLastCalledWith('/skills/placement')
    await answerPlacement(7, { question_id: 12, selected_answer: 'C' })
    expect(post).toHaveBeenLastCalledWith('/skills/placement/7/answer', { question_id: 12, selected_answer: 'C' })
    await skipPlacement()
    expect(post).toHaveBeenLastCalledWith('/skills/placement/skip')
  })
})
