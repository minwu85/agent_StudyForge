import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from './api'
import { getMistakes, practiceMistakes } from './mistakesApi'

vi.mock('./api', () => ({ api: { get: vi.fn(), post: vi.fn() } }))
const get = vi.mocked(api.get)
const post = vi.mocked(api.post)

beforeEach(() => {
  get.mockReset()
  post.mockReset()
  get.mockResolvedValue({ data: { total: 0, topics: [], items: [] } })
  post.mockResolvedValue({ data: { id: 5 } })
})

describe('mistakesApi', () => {
  it('asks for every open mistake without a topic parameter', async () => {
    await getMistakes()
    expect(get).toHaveBeenCalledWith('/mistakes', { params: {} })
  })

  it('treats an empty topic as no topic', async () => {
    await getMistakes('')
    expect(get).toHaveBeenCalledWith('/mistakes', { params: {} })
  })

  it('sends the topic when one is chosen', async () => {
    await getMistakes('Databases')
    expect(get).toHaveBeenCalledWith('/mistakes', { params: { topic: 'Databases' } })
  })

  it('posts the practice request and returns the new quiz', async () => {
    const quiz = await practiceMistakes({ topic: 'Databases', question_count: 10 })
    expect(post).toHaveBeenCalledWith('/mistakes/practice', { topic: 'Databases', question_count: 10 })
    expect(quiz).toEqual({ id: 5 })
  })
})
