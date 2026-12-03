import { api } from './api'
import type { OpenMistakesResponse, PracticeMistakesRequest } from '../types/Mistakes'
import type { QuizPublic } from '../types/Quiz'

export async function getMistakes(topic?: string): Promise<OpenMistakesResponse> {
  const { data } = await api.get<OpenMistakesResponse>('/mistakes', { params: topic ? { topic } : {} })
  return data
}

export async function practiceMistakes(request: PracticeMistakesRequest): Promise<QuizPublic> {
  const { data } = await api.post<QuizPublic>('/mistakes/practice', request)
  return data
}
