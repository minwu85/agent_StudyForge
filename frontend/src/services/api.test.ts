import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, setUnauthorizedHandler } from './api'

/** Answers every request with the given status, without a network, so the response interceptor runs for real. */
function answerWith(status: number | null) {
  api.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    if (status === null) throw new AxiosError('Network Error', 'ERR_NETWORK', config)
    const response = { status, data: {}, statusText: '', headers: {}, config } as AxiosResponse
    if (status >= 400) throw new AxiosError('x', 'E', config, undefined, response)
    return response
  }
}

const handler = vi.fn()
beforeEach(() => {
  handler.mockReset()
  setUnauthorizedHandler(handler)
})
afterEach(() => setUnauthorizedHandler(null))

describe('the 401 interceptor', () => {
  it('tells the app the session ended when an ordinary request is refused with 401', async () => {
    answerWith(401)
    await expect(api.get('/quizzes/1')).rejects.toBeDefined()
    expect(handler).toHaveBeenCalledOnce()
  })

  it.each(['/auth/me', '/auth/login', '/auth/register', '/auth/change-password'])(
    'does not treat a 401 from %s as an ended session (it is the normal answer there)',
    async (url) => {
      answerWith(401)
      await expect(api.post(url)).rejects.toBeDefined()
      expect(handler).not.toHaveBeenCalled()
    },
  )

  it.each([400, 403, 404, 422, 500])('ignores a %s', async (status) => {
    answerWith(status)
    await expect(api.get('/quizzes/1')).rejects.toBeDefined()
    expect(handler).not.toHaveBeenCalled()
  })

  it('ignores a request that got no answer at all', async () => {
    answerWith(null)
    await expect(api.get('/quizzes/1')).rejects.toBeDefined()
    expect(handler).not.toHaveBeenCalled()
  })

  it('still hands the original error to the page that asked, so it can show its own message', async () => {
    answerWith(401)
    await expect(api.get('/quizzes/1')).rejects.toMatchObject({ response: { status: 401 } })
  })

  it('does nothing, and does not fail, when no handler is registered', async () => {
    setUnauthorizedHandler(null)
    answerWith(401)
    await expect(api.get('/quizzes/1')).rejects.toBeDefined()
  })

  it('lets successful requests through untouched', async () => {
    answerWith(200)
    await expect(api.get('/quizzes/1')).resolves.toMatchObject({ status: 200 })
    expect(handler).not.toHaveBeenCalled()
  })
})
