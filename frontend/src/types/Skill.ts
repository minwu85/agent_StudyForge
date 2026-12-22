import type { AnswerOption, QuestionPublic } from './Question'

/** One of the five levels, 1 (Beginner) to 5 (Expert). */
export type Level = 1 | 2 | 3 | 4 | 5

export interface LevelInfo {
  level: number
  name: string
  from_rating: number
}

export interface TopicSkill {
  topic: string
  level: number
  level_name: string
  rating: number
  answers: number
  /** False until there is an answer, a placement or a hand-chosen level for this topic. */
  rated: boolean
  source: 'practice' | 'placement' | 'manual' | null
  /** 0 to 1 through the current level's band. */
  progress: number
  /** A lower level the person may accept; the app never applies it by itself. */
  suggested_level: number | null
  suggested_name: string | null
}

export interface OverallSkill {
  level: number | null
  name: string | null
  starting_level: number | null
  rated_topics: number
}

export type PlacementStatusName = 'not_started' | 'skipped' | 'completed'

export interface PlacementStatus {
  status: PlacementStatusName
  /** An unfinished placement quiz the person can carry on with. */
  run_id: number | null
}

export interface SkillEvent {
  id: number
  topic: string
  from_level: number
  to_level: number
  to_name: string
  created_at: string
}

export interface SkillsResponse {
  overall: OverallSkill
  placement: PlacementStatus
  topics: TopicSkill[]
  events: SkillEvent[]
  levels: LevelInfo[]
}

export interface PlacementTopicResult {
  topic: string
  answered: number
  correct: number
}

export interface PlacementResult {
  level: number
  level_name: string
  estimate: number
  answered: number
  correct: number
  topics: PlacementTopicResult[]
}

export interface PlacementState {
  id: number
  status: 'in_progress' | 'completed'
  answered: number
  total: number
  /** The next question, without its answer; null once finished. */
  question: QuestionPublic | null
  result: PlacementResult | null
}

export interface PlacementAnswer {
  question_id: number
  selected_answer: AnswerOption
}
