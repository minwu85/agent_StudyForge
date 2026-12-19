import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from './api'
import { changePassword, getMe, login, logout, logoutAll, register, updateProfile } from './authApi'

vi.mock('./api', () => ({ api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }))
const get = vi.mocked(api.get)
const post = vi.mocked(api.post)
const patch = vi.mocked(api.patch)
const USER = { id: 1, email: 'a@b.co', display_name: 'Ana', role: 'admin', avatar_colour: 'leaf', created_at: '2026-12-20T00:00:00' }

beforeEach(() => {
  get.mockReset().mockResolvedValue({ data: USER })
  post.mockReset().mockResolvedValue({ data: USER })
  patch.mockReset().mockResolvedValue({ data: USER })
})

describe('authApi', () => {
  it('registers with the three fields and returns the user', async () => {
    await expect(register({ email: 'a@b.co', display_name: 'Ana', password: 'long enough' })).resolves.toEqual(USER)
    expect(post).toHaveBeenCalledWith('/auth/register', { email: 'a@b.co', display_name: 'Ana', password: 'long enough' })
  })

  it('logs in with the email and password', async () => {
    await expect(login('a@b.co', 'long enough')).resolves.toEqual(USER)
    expect(post).toHaveBeenCalledWith('/auth/login', { email: 'a@b.co', password: 'long enough' })
  })

  it('asks who is signed in, signs out, and signs out everywhere', async () => {
    await expect(getMe()).resolves.toEqual(USER)
    expect(get).toHaveBeenCalledWith('/auth/me')

    await logout()
    expect(post).toHaveBeenCalledWith('/auth/logout')

    post.mockResolvedValue({ data: { ended: 3 } })
    await expect(logoutAll()).resolves.toBe(3)
    expect(post).toHaveBeenCalledWith('/auth/logout-all')
  })

  it('changes the profile with a PATCH of only the fields given', async () => {
    await expect(updateProfile({ avatar_colour: 'rose' })).resolves.toEqual(USER)
    expect(patch).toHaveBeenCalledWith('/auth/me', { avatar_colour: 'rose' })
  })

  it('sends the password change with the field names the server expects', async () => {
    await changePassword('old one', 'new one!!')
    expect(post).toHaveBeenCalledWith('/auth/change-password', { current_password: 'old one', new_password: 'new one!!' })
  })
})
