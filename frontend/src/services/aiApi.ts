import type { AiStatus } from '../types/Ai'
import { api } from './api'

export async function getAiStatus(): Promise<AiStatus> {
  const { data } = await api.get<AiStatus>('/ai')
  return data
}

export async function setAiEnabled(enabled: boolean): Promise<AiStatus> {
  const { data } = await api.put<AiStatus>('/ai', { enabled })
  return data
}
