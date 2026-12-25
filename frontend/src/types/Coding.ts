import type { Difficulty } from './Question'

export interface CodingQuestionSummary {
  id: number
  title: string
  difficulty: Difficulty
  function_name: string
}

export interface CodingExample {
  args: unknown[]
  expected: unknown
}

export interface CodingQuestionPublic extends CodingQuestionSummary {
  prompt: string
  starter_code: string
  examples: CodingExample[]
}

export type SubmissionStatus = 'passed' | 'failed' | 'error' | 'timeout'

export interface CaseResult {
  index: number
  visible: boolean
  ok: boolean
  ran: boolean
  args: unknown[] | null
  expected: unknown
  got: unknown
  error: string | null
}

export interface CodeSubmission {
  id: number
  status: SubmissionStatus
  passed: number
  total: number
  feedback: string
  duration_ms: number
  cases: CaseResult[]
  stdout: string
  stderr: string
  timed_out: boolean
  created_at: string
}

/** One earlier attempt, as the history list returns it: the outcome, without the code or the per-test detail. */
export interface SubmissionHistoryItem {
  id: number
  status: SubmissionStatus
  passed: number
  total: number
  feedback: string
  duration_ms: number
  created_at: string
}

export interface CodingStatus {
  enabled: boolean
  /** Whether this account may run code: only owners may. */
  allowed: boolean
}
