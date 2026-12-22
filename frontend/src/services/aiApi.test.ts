import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getAiStatus, setAiEnabled } from './aiApi'
import { api } from './api'

vi.mock('./api', () => ({ api: { get: vi.fn(), put: vi.fn() } }))
const get = vi.mocked(api.get)
const put = vi.mocked(api.put)

beforeEach(() => {
  for (const method of [get, put]) method.mockReset().mockResolvedValue({ data: { ok: true } })
})

describe('aiApi', () => {
  it('reads the status and returns the body', async () => {
    expect(await getAiStatus()).toEqual({ ok: true })
    expect(get).toHaveBeenCalledWith('/ai')
  })

  it('saves the switch and returns the new status', async () => {
    expect(await setAiEnabled(false)).toEqual({ ok: true })
    expect(put).toHaveBeenCalledWith('/ai', { enabled: false })
  })
})
