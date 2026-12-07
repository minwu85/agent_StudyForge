import type { Difficulty } from './Question'

export interface TopicWeek {
  id: number
  week_number: number
  title: string
}

/** What one topic holds, from GET /api/questions/topics/overview. */
export interface TopicOverview {
  topic: string
  question_count: number
  by_difficulty: Record<Difficulty, number>
  weeks: TopicWeek[]
  /** Questions generated from an uploaded document; the rest came with the built-in bank. */
  from_documents: number
  /** Question text only, never the options or the answer. */
  samples: string[]
}
