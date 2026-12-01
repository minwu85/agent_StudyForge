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

export interface CodingStatus {
  enabled: boolean
}
