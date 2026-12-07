import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from './api'
import { getCodingSubmissions } from './codingApi'

vi.mock('./api', () => ({ api: { get: vi.fn(), post: vi.fn() } }))
const get = vi.mocked(api.get)

beforeEach(() => {
  get.mockReset()
})

describe('codingApi', () => {
  it("asks for one problem's past attempts and returns the list as sent", async () => {
    const items = [{ id: 3, status: 'passed', passed: 3, total: 3, feedback: '', duration_ms: 9, created_at: '2026-12-01T00:00:00Z' }]
    get.mockResolvedValue({ data: items })

    await expect(getCodingSubmissions(7)).resolves.toEqual(items)
    expect(get).toHaveBeenCalledWith('/coding/questions/7/submissions')
  })
})
