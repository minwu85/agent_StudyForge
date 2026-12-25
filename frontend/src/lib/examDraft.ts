/**
 * An unfinished exam, kept in this browser so that leaving the page does not lose it: the answers, the flags, the
 * place, and when the time ends. It belongs to one quiz (matched by id and start time) and goes when that quiz is
 * handed in. Another browser or device starts afresh.
 */

import type { AnswerOption } from '../types/Question'
import type { QuizPublic } from '../types/Quiz'

export interface ExamDraft {
  startedAt: string
  /** Wall-clock milliseconds, set when the exam is first opened here; null for an exam with no limit. */
  endsAt: number | null
  answers: Record<number, AnswerOption>
  flagged: number[]
  index: number
}

const keyFor = (quizId: number) => `studyforge.exam.${quizId}`
const OPTIONS: unknown[] = ['A', 'B', 'C', 'D']

function read(quizId: number): Partial<ExamDraft> {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(keyFor(quizId)) ?? '{}')
    return parsed !== null && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {} // damaged, or storage is blocked
  }
}

/** What to open the exam with: what was saved for this quiz, checked value by value, or a fresh start. */
export function openDraft(quiz: QuizPublic, now: number): ExamDraft {
  const stored = read(quiz.id)
  const saved = stored.startedAt === quiz.started_at ? stored : {}
  const ids = quiz.quiz_questions.map((qq) => qq.question.id)

  const answers: Record<number, AnswerOption> = {}
  for (const id of ids) {
    const answer = saved.answers?.[id]
    if (OPTIONS.includes(answer)) answers[id] = answer as AnswerOption
  }

  const wholeLimit = quiz.time_limit_minutes ? now + quiz.time_limit_minutes * 60_000 : null
  const index = saved.index
  return {
    startedAt: quiz.started_at,
    // Never more than the whole limit from now, whatever the computer's clock has done since.
    endsAt:
      wholeLimit !== null && typeof saved.endsAt === 'number' ? Math.min(saved.endsAt, wholeLimit) : wholeLimit,
    answers,
    flagged: Array.isArray(saved.flagged) ? saved.flagged.filter((id) => ids.includes(id)) : [],
    index: typeof index === 'number' && Number.isInteger(index) && index >= 0 ? Math.min(index, ids.length - 1) : 0,
  }
}

export function writeDraft(quizId: number, draft: ExamDraft): void {
  try {
    window.localStorage.setItem(keyFor(quizId), JSON.stringify(draft))
  } catch {
    // Storage can be full or blocked. The exam then lasts as long as the page is open, as it used to.
  }
}

export function clearDraft(quizId: number): void {
  try {
    window.localStorage.removeItem(keyFor(quizId))
  } catch {
    // Nothing was kept if storage is blocked.
  }
}
