import type { AdminUser, AdminUserChange, AdminUserList } from '../types/Admin'
import { api } from './api'

export async function listAccounts(limit: number, offset: number): Promise<AdminUserList> {
  const { data } = await api.get<AdminUserList>('/admin/users', { params: { limit, offset } })
  return data
}

export async function changeAccount(userId: number, change: AdminUserChange): Promise<AdminUser> {
  const { data } = await api.patch<AdminUser>(`/admin/users/${userId}`, change)
  return data
}
