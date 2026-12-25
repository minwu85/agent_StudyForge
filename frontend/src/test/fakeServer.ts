/**
 * A stand-in for the server, for tests that draw whole pages through the route table. Mock the axios instance with it:
 * `vi.mock('../services/api', async () => (await import('./fakeServer')).apiModule)`.
 */
import { AxiosError, type AxiosResponse } from 'axios'
import { vi } from 'vitest'
import { plan } from './planData'
import { event, question, skills, topic } from './skillData'

const WHEN = '2026-12-20T10:00:00Z'
const user = { id: 1, email: 'ana@example.com', display_name: 'Ana', role: 'admin', avatar_colour: 'leaf', created_at: WHEN }
const answered = { ...question(1, 'Which structure is last in, first out?'), correct_answer: 'A', explanation: 'A stack.', source_document_id: null }
const quizRow = {
  id: 7, title: null, display_title: 'Databases', archived: false, topic: 'Databases', difficulty: null, week_ids: null,
  question_count: 2, time_limit_minutes: null, status: 'completed', correct_count: 1, score_percentage: 50,
  started_at: WHEN, completed_at: WHEN, time_taken_seconds: 60,
}
const memoryTopic = { topic: 'Databases', attempts: 4, accuracy_percentage: 50, recommended_difficulty: 'easy' }

/** What the server answers, by address. A page that asks for something not here fails its check. */
export const SERVER: Record<string, unknown> = {
  '/auth/me': user,
  '/messages/unread': { unread: 2 },
  '/messages': {
    unread: 1,
    items: [
      { id: 2, kind: 'level', title: 'Level up', body: 'Databases: now Competent.', link: '/skills', created_at: WHEN, read: false },
      { id: 1, kind: 'goal', title: 'Goal reached', body: '3 quizzes today.', link: '/', created_at: WHEN, read: true },
    ],
  },
  '/messages/settings': { goal: true, mistakes: true, level: false },
  '/ai': { available: true, enabled: false, provider: 'Anthropic', model: 'a-model', daily_limit: 50, used_today: 0 },
  '/dashboard': {
    total_quizzes: 1, average_score_percentage: 50, best_score_percentage: 50, streak_days: 1, quizzes_this_week: 1,
    questions_in_bank: 25, documents_ready: 1, open_mistakes: 1, in_progress: null, recent_quizzes: [quizRow],
    activity: [{ date: '2026-12-20', quizzes: 1 }],
    next_step: { kind: 'keep_going', title: 'Keep going', description: 'Take another quiz.', link: '/quiz/setup' },
  },
  '/plan': plan({ upcoming: [{ topic: 'Networks', score_percentage: 80, level_name: 'Developing', due_in_days: 2 }] as never }),
  '/preferences/dashboard': {
    welcome_note: 'Exams in June',
    widgets: ['numbers', 'recent', 'goal', 'activity', 'material', 'jump'].map((id) => ({ id, visible: true })),
  },
  '/preferences/goal': { daily_goal: 3 },
  '/skills': skills({ topics: [topic('Databases', { level: 3 })], events: [event(1, 'Databases', 3)] }),
  '/history': { total: 1, items: [quizRow] },
  '/questions/topics': [{ topic: 'Databases', question_count: 5, difficulties: ['easy'] }],
  '/questions/topics/overview': [
    {
      topic: 'Databases', question_count: 5, by_difficulty: { easy: 5, medium: 0, hard: 0 },
      weeks: [{ id: 10, week_number: 1, title: 'Fundamentals' }], from_documents: 0, samples: ['What is a key?'],
    },
  ],
  '/progress': {
    total_quizzes: 1, average_score_percentage: 50,
    score_trend: [{ quiz_id: 7, completed_at: WHEN, score_percentage: 50 }],
    topic_accuracy: [{ topic: 'Databases', accuracy_percentage: 50, attempts: 2 }],
  },
  '/memory/profile': {
    weak_topics: [memoryTopic], strong_topics: [], recommendation: 'Practise Databases next.',
    recent_mistakes: [
      { question_id: 1, question_text: 'What is a key?', topic: 'Databases', quiz_id: 7, selected_answer: 'B', correct_answer: 'A', created_at: WHEN },
    ],
  },
  '/mistakes': {
    total: 1, topics: [{ topic: 'Databases', count: 1 }],
    items: [{ question: answered, times_wrong: 1, last_selected_answer: 'B', last_wrong_at: WHEN }],
  },
  '/courses': [{ id: 1, name: 'Intro to CS', description: null }],
  '/courses/1/weeks': [{ id: 10, week_number: 1, title: 'Fundamentals', question_count: 5, difficulties: ['easy'] }],
  '/documents': [
    {
      id: 3, course_id: 1, week_id: 10, filename: 'notes.pdf', file_type: 'pdf', status: 'ready', page_count: 2,
      pages_needing_ocr: 0, chunk_count: 4, error_message: null, created_at: WHEN,
    },
  ],
  '/coding/status': { enabled: true, allowed: true },
  '/coding/questions': [{ id: 1, title: 'Sum of evens', difficulty: 'easy', function_name: 'sum_even' }],
  '/coding/questions/1': {
    id: 1, title: 'Sum of evens', difficulty: 'easy', function_name: 'sum_even', prompt: 'Write sum_even.',
    starter_code: 'def sum_even(n):\n    pass\n', examples: [{ args: [4], expected: 6 }],
  },
  '/coding/questions/1/submissions': [
    { id: 1, status: 'passed', passed: 3, total: 3, feedback: 'Good.', duration_ms: 12, created_at: WHEN },
  ],
  '/quizzes/7': {
    id: 7, title: null, topic: 'Databases', difficulty: null, week_ids: null, question_count: 2, time_limit_minutes: null,
    status: 'in_progress', started_at: WHEN,
    quiz_questions: [1, 2].map((n) => ({ question_order: n - 1, selected_answer: null, flagged: false, question: question(n) })),
  },
  '/results/7': {
    quiz_id: 7, question_count: 2, correct_count: 1, score_percentage: 50, started_at: WHEN, completed_at: WHEN,
    time_taken_seconds: 60,
  },
  '/results/7/review': {
    quiz_id: 7,
    items: [{ question_order: 0, selected_answer: 'B', is_correct: false, flagged: true, question: answered }],
  },
  '/admin/users': {
    total: 1,
    items: [{ id: 1, email: 'ana@example.com', display_name: 'Ana', role: 'admin', is_active: true, created_at: WHEN, last_login_at: WHEN }],
  },
}

/** What this test has changed about the server. Call `reset` before each test. */
export const server = {
  /** Addresses that answer something else. */
  answers: new Map<string, unknown>(),
  /** Addresses that fail, with the status they fail with (0: no answer at all). */
  down: new Map<string, number>(),
  /** Addresses that are never answered, for looking at a page while it waits. */
  waiting: new Set<string>(),
  /** Addresses asked for that nothing is set up for. */
  unknown: [] as string[],
  reset() {
    this.answers.clear()
    this.down.clear()
    this.waiting.clear()
    this.unknown.length = 0
  },
}

async function get(url: string) {
  if (server.waiting.has(url)) return pending()
  const status = server.down.get(url)
  if (status !== undefined) {
    const response = status ? ({ status, data: {} } as AxiosResponse) : undefined
    throw new AxiosError('failed', 'ERR', undefined, undefined, response)
  }
  if (server.answers.has(url)) return { data: structuredClone(server.answers.get(url)) }
  if (url in SERVER) return { data: structuredClone(SERVER[url]) }
  server.unknown.push(url)
  throw new Error(`nothing is set up for ${url}`)
}

const pending = () => new Promise(() => undefined)

export const apiModule = {
  api: { get: vi.fn(get), post: vi.fn(pending), put: vi.fn(pending), patch: vi.fn(pending), delete: vi.fn(pending) },
  setUnauthorizedHandler: () => undefined,
}
