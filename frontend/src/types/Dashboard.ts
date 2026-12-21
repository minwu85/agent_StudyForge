import type { QuizStatus } from './Quiz'

export interface QuizHistoryItem {
  id: number
  title: string | null
  /** The title, else the topic, else "Mixed quiz" (decided by the server). */
  display_title: string
  archived: boolean
  topic: string | null
  difficulty: string | null
  week_ids: number[] | null
  question_count: number
  time_limit_minutes: number | null
  status: QuizStatus
  correct_count: number | null
  score_percentage: number | null
  started_at: string
  completed_at: string | null
  time_taken_seconds: number | null
}

export interface QuizHistoryResponse {
  total: number
  items: QuizHistoryItem[]
}

export interface DayActivity {
  date: string
  quizzes: number
}

export interface NextStep {
  kind: 'resume' | 'upload' | 'first_quiz' | 'practice_weak' | 'review_mistakes' | 'keep_going'
  title: string
  description: string
  link: string
}

export interface DashboardResponse {
  total_quizzes: number
  average_score_percentage: number
  best_score_percentage: number | null
  streak_days: number
  quizzes_this_week: number
  questions_in_bank: number
  documents_ready: number
  open_mistakes: number
  in_progress: QuizHistoryItem | null
  recent_quizzes: QuizHistoryItem[]
  activity: DayActivity[]
  next_step: NextStep
}
