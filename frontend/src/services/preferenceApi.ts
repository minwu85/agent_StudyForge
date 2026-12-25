import type { DashboardPreferences } from '../types/Preferences'
import { api } from './api'

export async function getDashboardPreferences(): Promise<DashboardPreferences> {
  const { data } = await api.get<DashboardPreferences>('/preferences/dashboard')
  return data
}

export async function saveDashboardPreferences(preferences: DashboardPreferences): Promise<DashboardPreferences> {
  const { data } = await api.put<DashboardPreferences>('/preferences/dashboard', preferences)
  return data
}

export async function getDailyGoal(): Promise<{ daily_goal: number | null }> {
  const { data } = await api.get<{ daily_goal: number | null }>('/preferences/goal')
  return data
}

export async function saveDailyGoal(goal: number): Promise<{ daily_goal: number | null }> {
  const { data } = await api.put<{ daily_goal: number | null }>('/preferences/goal', { daily_goal: goal })
  return data
}
