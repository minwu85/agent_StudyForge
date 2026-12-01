import { api } from './api'
import type { AgentChatResponse } from '../types/Agent'

export async function sendAgentMessage(message: string, courseId: number): Promise<AgentChatResponse> {
  const { data } = await api.post<AgentChatResponse>('/agent/chat', { message, course_id: courseId })
  return data
}
