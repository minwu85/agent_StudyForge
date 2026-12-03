import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from './api'
import { getDashboard, getHistory } from './dashboardApi'

vi.mock('./api', () => ({ api: { get: vi.fn() } }))
const get = vi.mocked(api.get)

beforeEach(() => {
  get.mockReset()
  get.mockResolvedValue({ data: { total: 0, items: [] } })
})

describe('dashboardApi', () => {
  it('asks for the dashboard', async () => {
    await getDashboard()
    expect(get).toHaveBeenCalledWith('/dashboard')
  })

  it('sends only the filters that were chosen', async () => {
    await getHistory({ status: undefined, topic: '', limit: 10, offset: 0 })
    expect(get).toHaveBeenCalledWith('/history', { params: { limit: 10, offset: 0 } })
  })

  it('sends a status and topic when they are set', async () => {
    await getHistory({ status: 'completed', topic: 'Databases', limit: 10, offset: 20 })
    expect(get).toHaveBeenCalledWith('/history', {
      params: { status: 'completed', topic: 'Databases', limit: 10, offset: 20 },
    })
  })

  it('keeps an offset of zero, which is a real value', async () => {
    await getHistory({ offset: 0 })
    expect(get.mock.calls[0][1]).toEqual({ params: { offset: 0 } })
  })
})
