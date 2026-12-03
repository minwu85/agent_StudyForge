import type { AnswerOption, QuestionWithAnswer } from './Question'

export interface OpenMistake {
  question: QuestionWithAnswer
  times_wrong: number
  last_selected_answer: AnswerOption | null
  last_wrong_at: string | null
}

export interface TopicCount {
  topic: string
  count: number
}

export interface OpenMistakesResponse {
  total: number
  topics: TopicCount[]
  items: OpenMistake[]
}

export interface PracticeMistakesRequest {
  topic?: string | null
  question_count?: number
  time_limit_minutes?: number | null
}
