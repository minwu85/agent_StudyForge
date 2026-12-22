/**
 * Every form control on every page needs a name a screen reader can announce. A `placeholder` is not a name,
 * and a `<label>` that isn't linked to its field doesn't count. Written after Quiz Setup turned out to have
 * seven unlinked labels; this keeps the whole class of mistake from coming back. The same pages are also checked
 * for exactly one level-1 heading, which is what a screen reader jumps to first.
 */
import { render, waitFor } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../auth/AuthProvider'
import { ThemeProvider } from '../components/layout/ThemeProvider'
import { Assistant } from '../pages/Assistant/Assistant'
import { Login } from '../pages/Auth/Login'
import { Register } from '../pages/Auth/Register'
import { Coding } from '../pages/Coding/Coding'
import { Documents } from '../pages/Documents/Documents'
import { History } from '../pages/History/History'
import { QuizSetup } from '../pages/QuizSetup/QuizSetup'
import { Settings } from '../pages/Settings/Settings'
import { Study } from '../pages/Study/Study'
import { Tutor } from '../pages/Tutor/Tutor'

const course = { id: 1, name: 'Intro to CS', description: null }
const week = { id: 10, week_number: 1, title: 'Fundamentals', question_count: 5, difficulties: ['easy' as const] }
const problem = {
  id: 1, title: 'Sum', difficulty: 'easy' as const, function_name: 'sum_even', prompt: 'Write sum_even.',
  starter_code: 'def sum_even(n):\n    pass\n', examples: [],
}

vi.mock('../services/authApi', () => ({ getMe: vi.fn(async () => Promise.reject(new Error('401'))) }))
vi.mock('../services/courseApi', () => ({ getCourses: vi.fn(async () => [course]), getWeeks: vi.fn(async () => [week]) }))
vi.mock('../services/dashboardApi', () => ({
  getHistory: vi.fn(async () => ({ total: 1, items: [] })),
  getDashboard: vi.fn(),
}))
vi.mock('../services/quizApi', () => ({
  getTopics: vi.fn(async () => [{ topic: 'Databases', question_count: 3, difficulties: ['easy'] }]),
  createQuiz: vi.fn(),
  generateQuestions: vi.fn(),
}))
vi.mock('../services/documentApi', () => ({
  getDocuments: vi.fn(async () => []), uploadDocument: vi.fn(), deleteDocument: vi.fn(), searchDocuments: vi.fn(),
}))
vi.mock('../services/studyApi', () => ({ askStudy: vi.fn() }))
vi.mock('../services/aiApi', () => ({ getAiStatus: vi.fn(() => new Promise(() => {})), setAiEnabled: vi.fn() }))
vi.mock('../services/agentApi', () => ({ sendAgentMessage: vi.fn() }))
vi.mock('../services/tutorApi', () => ({ createTutorSession: vi.fn(), getTutorHint: vi.fn(), submitTutorAnswer: vi.fn() }))
vi.mock('../services/codingApi', () => ({
  getCodingStatus: vi.fn(async () => ({ enabled: true })),
  getCodingQuestions: vi.fn(async () => [problem]),
  getCodingQuestion: vi.fn(async () => problem),
  getCodingSubmissions: vi.fn(async () => []),
  submitCode: vi.fn(),
}))

const PAGES: [string, () => ReactElement, string][] = [
  ['Quiz Setup', () => <QuizSetup />, 'Intro to CS'],
  ['Documents', () => <Documents />, 'Documents'],
  ['Study', () => <Study />, 'Study'],
  ['Assistant', () => <Assistant />, 'Assistant'],
  ['Tutor', () => <Tutor />, 'Tutor'],
  ['Coding', () => <Coding />, 'Coding'],
  ['History', () => <History />, 'History'],
  ['Settings', () => <ThemeProvider><Settings /></ThemeProvider>, 'Settings'],
  ['Sign in', () => <AuthProvider><Login /></AuthProvider>, 'Sign in'],
  ['Register', () => <AuthProvider><Register /></AuthProvider>, 'Create your account'],
]

describe('every page has exactly one level-1 heading', () => {
  it.each(PAGES)('%s', async (_name, page, readyText) => {
    const { findAllByText, findAllByRole } = render(<MemoryRouter>{page()}</MemoryRouter>)
    await findAllByText(readyText)
    expect(await findAllByRole('heading', { level: 1 }), `level-1 headings in ${_name}`).toHaveLength(1)
  })
})

describe('form controls have accessible names', () => {
  it.each(PAGES)('%s', async (_name, page, readyText) => {
    const { container, findAllByText } = render(<MemoryRouter>{page()}</MemoryRouter>)
    await findAllByText(readyText)
    await waitFor(() => expect(container.querySelectorAll('input, select, textarea').length).toBeGreaterThan(0))
    await new Promise((resolve) => setTimeout(resolve, 50)) // let the mocked data settle into the form

    const controls = [...container.querySelectorAll<HTMLElement>('input, select, textarea')].filter(
      (el) => (el as HTMLInputElement).type !== 'hidden',
    )

    expect(controls.length).toBeGreaterThan(0)
    for (const control of controls) {
      expect(control, `unnamed <${control.tagName.toLowerCase()} ${control.getAttribute('type') ?? ''}> in ${_name}`).toHaveAccessibleName()
    }
  })
})
