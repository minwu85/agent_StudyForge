import { api } from './api'
import type { PlanResponse } from '../types/Plan'

export async function getPlan(): Promise<PlanResponse> {
  const { data } = await api.get<PlanResponse>('/plan')
  return data
}
