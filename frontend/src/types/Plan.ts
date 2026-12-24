import type { Difficulty } from './Question'

export interface PlanTask {
  kind: 'resume' | 'mistakes' | 'review' | 'new' | 'upload'
  title: string
  /** Why it is on the list. */
  reason: string
  link: string
  topic: string | null
  level_name: string | null
  difficulty: Difficulty | null
}

export interface PlanDone {
  topic: string
  correct: number
  answered: number
}

export interface PlanUpcoming {
  topic: string
  /** 0: due now, but today's list was full. */
  due_in_days: number
  score_percentage: number
  level_name: string | null
}

export interface PlanResponse {
  /** The day this plan is for (UTC), as YYYY-MM-DD. */
  date: string
  has_level: boolean
  tasks: PlanTask[]
  done_today: PlanDone[]
  upcoming: PlanUpcoming[]
}
