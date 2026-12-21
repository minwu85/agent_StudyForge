import type { UserRole } from './Auth'

/** One account as an owner sees it: account facts only, never anyone's quizzes, documents or answers. */
export interface AdminUser {
  id: number
  email: string
  display_name: string
  role: UserRole
  is_active: boolean
  created_at: string
  last_login_at: string | null
}

export interface AdminUserList {
  total: number
  items: AdminUser[]
}

/** A field left out is left alone. */
export interface AdminUserChange {
  role?: UserRole
  is_active?: boolean
}
