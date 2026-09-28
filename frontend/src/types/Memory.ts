import type { AnswerOption, Difficulty } from './Question'

export interface TopicMemory {
  topic: string
  attempts: number
  accuracy_percentage: number
  recommended_difficulty: Difficulty
}

export interface MistakePublic {
  question_id: number
  question_text: string
  topic: string
  quiz_id: number
  selected_answer: AnswerOption | null
  correct_answer: AnswerOption
  created_at: string
}

export interface MemoryProfileResponse {
  weak_topics: TopicMemory[]
  strong_topics: TopicMemory[]
  recommendation: string | null
  recent_mistakes: MistakePublic[]
}
