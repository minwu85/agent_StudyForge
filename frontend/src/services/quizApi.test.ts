import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from './api'
import { getTopicOverview } from './quizApi'

vi.mock('./api', () => ({ api: { get: vi.fn(), post: vi.fn() } }))
const get = vi.mocked(api.get)

beforeEach(() => get.mockReset())

describe('quizApi', () => {
  it('asks for the topic overview and returns the list as sent', async () => {
    const overview = [{ topic: 'Databases', question_count: 6 }]
    get.mockResolvedValue({ data: overview })

    await expect(getTopicOverview()).resolves.toEqual(overview)
    expect(get).toHaveBeenCalledWith('/questions/topics/overview')
  })
})
