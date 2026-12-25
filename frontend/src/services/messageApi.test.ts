import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MESSAGES_CHANGED } from '../lib/messagesChanged'
import { api } from './api'
import { getUnreadCount, markAllRead, markMessageRead, setMessageWanted } from './messageApi'
import { submitQuiz } from './quizApi'
import { markEventsSeen } from './skillApi'

vi.mock('./api', () => ({ api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }))

const heard = vi.fn()
beforeEach(() => {
  heard.mockReset()
  window.addEventListener(MESSAGES_CHANGED, heard)
  vi.mocked(api.get).mockReset().mockResolvedValue({ data: { unread: 4 } })
  vi.mocked(api.post).mockReset().mockResolvedValue({ data: { unread: 2 } })
  vi.mocked(api.patch).mockReset().mockResolvedValue({ data: {} })
})
afterEach(() => window.removeEventListener(MESSAGES_CHANGED, heard))

describe('message requests', () => {
  it('uses the message routes', async () => {
    expect(await getUnreadCount()).toBe(4)
    expect(await markMessageRead(7)).toBe(2)
    await markAllRead(9)
    await setMessageWanted('level', false)

    expect(api.get).toHaveBeenCalledWith('/messages/unread')
    expect(api.post).toHaveBeenNthCalledWith(1, '/messages/7/read')
    expect(api.post).toHaveBeenNthCalledWith(2, '/messages/read-all', { up_to: 9 })
    expect(api.patch).toHaveBeenCalledWith('/messages/settings', { level: false })
  })
})

describe('the bell is told to ask again', () => {
  it.each([
    ['one message is read', () => markMessageRead(1)],
    ['all are read', () => markAllRead(1)],
    ['a quiz is handed in', () => submitQuiz(1, { answers: [] })],
    ['"Got it" is pressed', () => markEventsSeen()],
  ])('after %s', async (_after, act) => {
    await act()
    expect(heard).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['reading', () => markMessageRead(1)],
    ['handing in', () => submitQuiz(1, { answers: [] })],
  ])('but not when %s fails', async (_what, act) => {
    vi.mocked(api.post).mockRejectedValue(new Error('offline'))
    await expect(act()).rejects.toThrow()
    expect(heard).not.toHaveBeenCalled()
  })
})
