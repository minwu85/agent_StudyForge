export type UserRole = 'user' | 'admin'

export interface User {
  id: number
  email: string
  display_name: string
  role: UserRole
  avatar_colour: string
  created_at: string
}

export interface RegisterInput {
  email: string
  display_name: string
  password: string
}
