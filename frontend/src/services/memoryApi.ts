import { api } from './api'
import type { MemoryProfileResponse } from '../types/Memory'

export async function getMemoryProfile(): Promise<MemoryProfileResponse> {
  const { data } = await api.get<MemoryProfileResponse>('/memory/profile')
  return data
}
