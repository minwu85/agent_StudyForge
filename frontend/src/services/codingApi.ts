import { api } from './api'
import type {
  CodeSubmission,
  CodingQuestionPublic,
  CodingQuestionSummary,
  CodingStatus,
  SubmissionHistoryItem,
} from '../types/Coding'

export async function getCodingStatus(): Promise<CodingStatus> {
  const { data } = await api.get<CodingStatus>('/coding/status')
  return data
}

export async function getCodingQuestions(): Promise<CodingQuestionSummary[]> {
  const { data } = await api.get<CodingQuestionSummary[]>('/coding/questions')
  return data
}

export async function getCodingQuestion(questionId: number): Promise<CodingQuestionPublic> {
  const { data } = await api.get<CodingQuestionPublic>(`/coding/questions/${questionId}`)
  return data
}

export async function submitCode(questionId: number, code: string): Promise<CodeSubmission> {
  const { data } = await api.post<CodeSubmission>(`/coding/questions/${questionId}/submit`, { code })
  return data
}

/** The student's earlier attempts at one problem, newest first (the server keeps the ten latest by default). */
export async function getCodingSubmissions(questionId: number): Promise<SubmissionHistoryItem[]> {
  const { data } = await api.get<SubmissionHistoryItem[]>(`/coding/questions/${questionId}/submissions`)
  return data
}
