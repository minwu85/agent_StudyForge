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
