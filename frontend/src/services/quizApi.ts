import { announceMessagesChanged } from '../lib/messagesChanged'
import { api } from './api'
import type { ResultSummary, ReviewResponse } from '../types/Result'
import type {
  BulkQuizAction,
  BulkQuizResult,
  QuestionGenerationRequest,
  QuestionGenerationResponse,
  QuizCreateRequest,
  QuizPublic,
  QuizSubmitRequest,
  QuizUpdateRequest,
} from '../types/Quiz'
import type { TopicSummary } from '../types/Question'
import type { TopicOverview } from '../types/Topics'

export async function getTopics(): Promise<TopicSummary[]> {
  const { data } = await api.get<TopicSummary[]>('/questions/topics')
  return data
}

export async function getTopicOverview(): Promise<TopicOverview[]> {
  const { data } = await api.get<TopicOverview[]>('/questions/topics/overview')
  return data
}

export async function createQuiz(request: QuizCreateRequest): Promise<QuizPublic> {
  const { data } = await api.post<QuizPublic>('/quizzes', request)
  return data
}

export async function generateQuestions(request: QuestionGenerationRequest): Promise<QuestionGenerationResponse> {
  const { data } = await api.post<QuestionGenerationResponse>('/quizzes/generate-questions', request)
  return data
}

export async function getQuiz(quizId: number): Promise<QuizPublic> {
  const { data } = await api.get<QuizPublic>(`/quizzes/${quizId}`)
  return data
}

export async function submitQuiz(quizId: number, request: QuizSubmitRequest): Promise<QuizPublic> {
  const { data } = await api.post<QuizPublic>(`/quizzes/${quizId}/submit`, request)
  announceMessagesChanged() // handing in is what writes messages
  return data
}

export async function getResultSummary(quizId: number): Promise<ResultSummary> {
  const { data } = await api.get<ResultSummary>(`/results/${quizId}`)
  return data
}

export async function getReview(quizId: number): Promise<ReviewResponse> {
  const { data } = await api.get<ReviewResponse>(`/results/${quizId}/review`)
  return data
}

export async function updateQuiz(quizId: number, changes: QuizUpdateRequest): Promise<QuizPublic> {
  const { data } = await api.patch<QuizPublic>(`/quizzes/${quizId}`, changes)
  return data
}

export async function deleteQuiz(quizId: number): Promise<void> {
  await api.delete(`/quizzes/${quizId}`)
}

/** A new, unfinished quiz with the same questions in a new order. */
export async function retakeQuiz(quizId: number): Promise<QuizPublic> {
  const { data } = await api.post<QuizPublic>(`/quizzes/${quizId}/retake`)
  return data
}

export async function bulkQuizzes(ids: number[], action: BulkQuizAction): Promise<BulkQuizResult> {
  const { data } = await api.post<BulkQuizResult>('/quizzes/bulk', {
    ids,
    action,
  })
  return data
}
