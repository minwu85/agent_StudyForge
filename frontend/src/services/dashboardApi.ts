import { api } from './api'
import type { DashboardResponse, QuizHistoryResponse } from '../types/Dashboard'
import type { QuizStatus } from '../types/Quiz'

export type ArchiveFilter = 'exclude' | 'only' | 'include'

export interface HistoryQuery {
  status?: QuizStatus
  topic?: string
  /** Search in the title and topic. */
  q?: string
  archived?: ArchiveFilter
  limit?: number
  offset?: number
}

export async function getDashboard(): Promise<DashboardResponse> {
  const { data } = await api.get<DashboardResponse>('/dashboard')
  return data
}

export async function getHistory(query: HistoryQuery = {}): Promise<QuizHistoryResponse> {
  // Leave out empty filters so the URL stays clean and the backend sees only what was chosen.
  const params = Object.fromEntries(Object.entries(query).filter(([, value]) => value !== undefined && value !== ''))
  const { data } = await api.get<QuizHistoryResponse>('/history', { params })
  return data
}
