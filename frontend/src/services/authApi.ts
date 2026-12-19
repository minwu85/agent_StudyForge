import type { RegisterInput, User } from '../types/Auth'
import { api } from './api'

// The session lives in an HttpOnly cookie the browser sends by itself; no token ever passes through this code.

export async function register(input: RegisterInput): Promise<User> {
  const { data } = await api.post<User>('/auth/register', input)
  return data
}

export async function login(email: string, password: string): Promise<User> {
  const { data } = await api.post<User>('/auth/login', { email, password })
  return data
}

export async function logout(): Promise<void> {
  await api.post('/auth/logout')
}

export async function logoutAll(): Promise<number> {
  const { data } = await api.post<{ ended: number }>('/auth/logout-all')
  return data.ended
}

export async function getMe(): Promise<User> {
  const { data } = await api.get<User>('/auth/me')
  return data
}

export async function updateProfile(changes: { display_name?: string; avatar_colour?: string }): Promise<User> {
  const { data } = await api.patch<User>('/auth/me', changes)
  return data
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  await api.post('/auth/change-password', { current_password: currentPassword, new_password: newPassword })
}
