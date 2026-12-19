import { AxiosError, type AxiosResponse } from 'axios'
import { describe, expect, it } from 'vitest'
import { messageFrom, statusOf } from './apiError'

const failure = (status: number, data: unknown) =>
  new AxiosError('failed', 'ERR_BAD_REQUEST', undefined, undefined, { status, data } as AxiosResponse)

describe('messageFrom', () => {
  it("shows the server's own words", () => {
    expect(messageFrom(failure(401, { detail: 'Incorrect email or password.' }), 'fallback')).toBe('Incorrect email or password.')
  })

  it('shows the first problem of a list and drops the "Value error, " prefix FastAPI adds', () => {
    const detail = [{ msg: 'Value error, Enter a valid email address.' }, { msg: 'second' }]
    expect(messageFrom(failure(422, { detail }), 'fallback')).toBe('Enter a valid email address.')
  })

  it('falls back when the server sent nothing usable, and for errors that are not from the server', () => {
    expect(messageFrom(failure(500, {}), 'fallback')).toBe('fallback')
    expect(messageFrom(failure(500, { detail: '' }), 'fallback')).toBe('fallback')
    expect(messageFrom(new AxiosError('Network Error'), 'fallback')).toBe('fallback')
    expect(messageFrom(new Error('boom'), 'fallback')).toBe('fallback')
  })
})

describe('statusOf', () => {
  it('is the HTTP status, or null when there was no answer or it was not an HTTP error', () => {
    expect(statusOf(failure(401, {}))).toBe(401)
    expect(statusOf(new AxiosError('Network Error'))).toBeNull()
    expect(statusOf(new Error('x'))).toBeNull()
  })
})
