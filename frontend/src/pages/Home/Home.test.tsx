import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as dashboardApi from '../../services/dashboardApi'
import * as planApi from '../../services/planApi'
import * as skillApi from '../../services/skillApi'
import { plan, task } from '../../test/planData'
import { event, skills } from '../../test/skillData'
import type { DashboardResponse, QuizHistoryItem } from '../../types/Dashboard'
import { ACCENTS } from '../../components/ui/accents'
import { NAV_ITEMS } from '../../components/layout/navigation'
import { Home } from './Home'

vi.mock('../../services/dashboardApi', () => ({ getDashboard: vi.fn() }))
const getDashboard = vi.mocked(dashboardApi.getDashboard)
vi.mock('../../services/planApi', () => ({ getPlan: vi.fn() }))
const getPlan = vi.mocked(planApi.getPlan)
vi.mock('../../services/preferenceApi', () => ({
  // The standard layout; arranging it is covered in HomeLayout.test.tsx.
  getDashboardPreferences: vi.fn(async () => ({
    welcome_note: null,
    widgets: ['numbers', 'recent', 'goal', 'activity', 'material', 'jump'].map((id) => ({ id, visible: true })),
  })),
  saveDashboardPreferences: vi.fn(),
  getDailyGoal: vi.fn(async () => ({ daily_goal: 3 })),
  saveDailyGoal: vi.fn(),
}))
vi.mock('../../services/skillApi', () => ({ getSkills: vi.fn(), setOverallLevel: vi.fn(), skipPlacement: vi.fn(), markEventsSeen: vi.fn() }))
const getSkills = vi.mocked(skillApi.getSkills)
const skipPlacement = vi.mocked(skillApi.skipPlacement)

const quiz = (id: number, topic: string | null, score: number): QuizHistoryItem => ({
  id, title: null, display_title: topic ?? 'Mixed quiz', archived: false, topic, difficulty: 'easy', week_ids: null, question_count: 10, time_limit_minutes: null, status: 'completed',
  correct_count: score / 10, score_percentage: score, started_at: '2026-12-01T10:00:00Z',
  completed_at: '2026-12-01T10:10:00Z', time_taken_seconds: 600,
})

function dashboard(overrides: Partial<DashboardResponse> = {}): DashboardResponse {
  return {
    total_quizzes: 3, average_score_percentage: 66.7, best_score_percentage: 90, streak_days: 4,
    quizzes_this_week: 2, questions_in_bank: 50, documents_ready: 2, open_mistakes: 4, in_progress: null,
    recent_quizzes: [quiz(3, 'Databases', 90), quiz(2, null, 50)],
    activity: Array.from({ length: 14 }, (_, i) => ({ date: `2026-11-${String(20 + i).padStart(2, '0')}`, quizzes: i === 13 ? 2 : 0 })),
    next_step: { kind: 'practice_weak', title: 'Practice Data Structures', description: 'It is your weakest topic.', link: '/quiz/setup?topic=Data%20Structures&difficulty=easy' },
    ...overrides,
  }
}

const renderHome = () => render(<MemoryRouter><Home /></MemoryRouter>)

beforeEach(() => {
  window.localStorage.clear()
  getDashboard.mockReset()
  getDashboard.mockResolvedValue(dashboard())
  // Without a plan the banner shows the dashboard's own suggestion; the plan has its tests at the end.
  getPlan.mockReset().mockRejectedValue(new Error('no plan'))
  getSkills.mockReset().mockResolvedValue(skills({ placement: { status: 'completed', run_id: null } }))
  skipPlacement.mockReset().mockResolvedValue({ status: 'skipped', run_id: null })
})

describe('Home dashboard', () => {
  it('shows the stat tiles with real numbers', async () => {
    renderHome()
    const numbers = await screen.findByRole('region', { name: 'Your numbers' })

    expect(within(numbers).getByRole('group', { name: 'Day streak' })).toHaveTextContent('4')
    expect(within(numbers).getByRole('group', { name: 'Quizzes this week' })).toHaveTextContent('2')
    expect(within(numbers).getByRole('group', { name: 'Average score' })).toHaveTextContent('66.7%')
    expect(within(numbers).getByRole('group', { name: 'Best score' })).toHaveTextContent('90%')
  })

  it('shows a dash instead of 0% before any quiz has been taken', async () => {
    getDashboard.mockResolvedValue(dashboard({ total_quizzes: 0, average_score_percentage: 0, best_score_percentage: null, recent_quizzes: [] }))
    renderHome()
    const numbers = await screen.findByRole('region', { name: 'Your numbers' })

    expect(within(numbers).getByRole('group', { name: 'Average score' })).toHaveTextContent('—')
    expect(within(numbers).getByRole('group', { name: 'Best score' })).toHaveTextContent('—')
    expect(within(numbers).queryByText('0%')).not.toBeInTheDocument()
  })

  it('offers the suggested next step as a link', async () => {
    renderHome()
    expect(await screen.findByText('Practice Data Structures')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Go/ })).toHaveAttribute('href', '/quiz/setup?topic=Data%20Structures&difficulty=easy')
  })

  it('lists recent quizzes as links to their results, with scores', async () => {
    renderHome()
    const first = await screen.findByRole('link', { name: /Databases/ })
    expect(first).toHaveAttribute('href', '/results/3')
    expect(first).toHaveTextContent('90%')
    expect(screen.getByRole('link', { name: /Mixed topics/ })).toHaveAttribute('href', '/results/2')
  })

  it('says so when there are no quizzes yet', async () => {
    getDashboard.mockResolvedValue(dashboard({ recent_quizzes: [] }))
    renderHome()
    expect(await screen.findByText(/Nothing yet/)).toBeInTheDocument()
  })

  it('draws fourteen days, each readable on its own', async () => {
    renderHome()
    const strip = await screen.findByRole('list', { name: /last two weeks/ })
    const days = within(strip).getAllByRole('listitem')
    expect(days).toHaveLength(14)
    expect(days[13]).toHaveAccessibleName(/2 quizzes/)
    expect(days[0]).toHaveAccessibleName(/no quizzes/)
  })

  it('uses the singular for one quiz in a day', async () => {
    const data = dashboard()
    data.activity[13] = { date: data.activity[13].date, quizzes: 1 }
    getDashboard.mockResolvedValue(data)
    renderHome()
    const strip = await screen.findByRole('list', { name: /last two weeks/ })
    expect(within(strip).getAllByRole('listitem')[13]).toHaveAccessibleName(/1 quiz$/)
  })

  it('shows the documents and question counts', async () => {
    renderHome()
    await screen.findByText('Your material')
    expect(screen.getByText('Documents ready').nextElementSibling).toHaveTextContent('2')
    expect(screen.getByText('Questions in the bank').nextElementSibling).toHaveTextContent('50')
  })

  it('links the number of open mistakes to the notebook', async () => {
    renderHome()
    await screen.findByText('Mistakes to review')
    const count = screen.getByText('Mistakes to review').closest('div')?.querySelector('a') as HTMLElement
    expect(count).toHaveTextContent('4')
    expect(count).toHaveAttribute('href', '/mistakes')
  })

  it("counts today's quizzes, the last day of the activity list, towards the daily goal", async () => {
    renderHome()
    const goal = await screen.findByRole('region', { name: 'Daily goal' })
    expect(goal).toHaveTextContent('2/3')
    expect(goal).toHaveTextContent("1 more quiz to go today.")
  })

  it('a streak of zero says how to start one', async () => {
    getDashboard.mockResolvedValue(dashboard({ streak_days: 0 }))
    renderHome()
    expect(await screen.findByText(/Finish a quiz today to start one/)).toBeInTheDocument()
  })

  it('still links to every section when the data cannot be loaded', async () => {
    getDashboard.mockRejectedValue(new Error('offline'))
    renderHome()

    const jump = await screen.findByRole('region', { name: 'All sections' })
    const hrefs = within(jump).getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual(['/assistant', '/documents', '/study', '/tutor', '/topics', '/quiz/setup', '/coding', '/mistakes', '/plan', '/history', '/progress', '/skills'])
  })

  it('colours each section tile like its sidebar entry, so a section is one colour everywhere', async () => {
    getDashboard.mockRejectedValue(new Error('offline'))
    renderHome()

    const jump = await screen.findByRole('region', { name: 'All sections' })
    for (const link of within(jump).getAllByRole('link')) {
      const item = NAV_ITEMS.find((nav) => nav.to === link.getAttribute('href'))
      expect(item, `no sidebar entry for ${link.getAttribute('href')}`).toBeDefined()
      const chip = link.querySelector('span') as HTMLElement
      expect(chip.className).toContain(ACCENTS[item!.accent].chip)
    }
  })

  it('shows a streak chip in the welcome banner from one day up, and none at zero', async () => {
    renderHome()
    const banner = await screen.findByRole('region', { name: 'Welcome' })
    expect(await within(banner).findByText('4 day streak')).toBeInTheDocument()
  })

  it('says nothing about a streak in the banner when there is none (a missed day is never pointed out)', async () => {
    getDashboard.mockResolvedValue(dashboard({ streak_days: 0 }))
    renderHome()
    const banner = await screen.findByRole('region', { name: 'Welcome' })
    await within(banner).findByText('Practice Data Structures')
    expect(within(banner).queryByText(/streak/i)).not.toBeInTheDocument()
  })

  it('gives the next step a button in the banner', async () => {
    renderHome()
    const banner = await screen.findByRole('region', { name: 'Welcome' })
    expect(await within(banner).findByRole('link', { name: /Go/ })).toHaveAttribute('href', expect.stringContaining('/quiz/setup'))
  })

  it('asks a new person where to start, and stops asking once they skip', async () => {
    getSkills.mockResolvedValue(skills())
    const user = userEvent.setup({ delay: null })
    renderHome()
    expect(await screen.findByRole('region', { name: 'Choose your starting level' })).toBeInTheDocument()
    getSkills.mockResolvedValue(skills({ placement: { status: 'skipped', run_id: null } }))
    await user.click(screen.getByRole('button', { name: 'Skip for now' }))
    expect(skipPlacement).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Choose your starting level' })).not.toBeInTheDocument())
    expect(getSkills).toHaveBeenCalledTimes(2) // the page asked again after the answer
  })

  it('does not ask a person who has already decided', async () => {
    renderHome()
    await screen.findByRole('region', { name: 'Your numbers' })
    expect(screen.queryByRole('region', { name: 'Choose your starting level' })).not.toBeInTheDocument()
  })

  it('shows a level-up once, near the top', async () => {
    getSkills.mockResolvedValue(skills({ placement: { status: 'completed', run_id: null }, events: [event(1, 'Databases', 3)] }))
    renderHome()
    expect(await screen.findByRole('region', { name: 'Level up' })).toHaveTextContent('Databases: now Competent')
  })

  it('carries on with no mention of levels when they cannot be loaded', async () => {
    getSkills.mockRejectedValue(new Error('offline'))
    renderHome()
    await screen.findByRole('region', { name: 'Your numbers' })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Choose your starting level' })).not.toBeInTheDocument()
  })

  it('shows a calm warning, not a blank page, when the backend is down', async () => {
    getDashboard.mockRejectedValue(new Error('offline'))
    renderHome()

    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not load your dashboard/)
    expect(screen.queryByRole('region', { name: 'Your numbers' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Start a New Quiz' })).toHaveAttribute('href', '/quiz/setup')
  })
})

describe("Home: today's plan", () => {
  const today = async () => screen.findByRole('group', { name: 'Today' })

  it('takes the place of the single suggestion, showing the first task with a button and two more as links', async () => {
    getPlan.mockResolvedValue(
      plan({
        tasks: [
          task({ title: 'Fix your mistakes', reason: '3 questions.', link: '/mistakes' }),
          task(),
          task({ title: 'Start Heaps', link: '/quiz/setup?topic=Heaps' }),
          task({ title: 'Upload your notes', link: '/documents' }),
        ],
      }),
    )
    renderHome()

    const box = await today()

    expect(within(box).getByRole('link', { name: 'Start: Fix your mistakes' })).toHaveAttribute('href', '/mistakes')
    expect(box).toHaveTextContent('3 questions.')
    expect(within(box).getByRole('link', { name: /Then: Review Databases/ })).toHaveAttribute(
      'href',
      '/quiz/setup?topic=Databases&difficulty=easy',
    )
    expect(within(box).getByRole('link', { name: /Then: Start Heaps/ })).toBeInTheDocument()
    expect(box).not.toHaveTextContent('Upload your notes')
    expect(within(box).getByRole('link', { name: 'See the whole plan' })).toHaveAttribute('href', '/plan')
    expect(screen.queryByText('Practice Data Structures')).not.toBeInTheDocument()
    expect(screen.queryByText('Your next step')).not.toBeInTheDocument()
  })

  it('says when nothing is due, and what comes back next', async () => {
    getPlan.mockResolvedValue(
      plan({ tasks: [], upcoming: [{ topic: 'Heaps', due_in_days: 1, score_percentage: 80, level_name: null }] }),
    )
    renderHome()

    const box = await today()

    expect(box).toHaveTextContent('Nothing is due today. Next: Heaps, tomorrow.')
    expect(within(box).getAllByRole('link')).toHaveLength(1)
  })

  it('names nothing next when there is nothing', async () => {
    getPlan.mockResolvedValue(plan({ tasks: [] }))
    renderHome()

    expect(await today()).not.toHaveTextContent('Next:')
  })

  it('still shows the plan when the rest of the dashboard cannot be loaded', async () => {
    getDashboard.mockRejectedValue(new Error('offline'))
    getPlan.mockResolvedValue(plan())
    renderHome()

    expect(await today()).toHaveTextContent('Review Databases')
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })

  it('does not flash the old suggestion while the plan is on its way', async () => {
    getPlan.mockReturnValue(new Promise(() => {}))
    renderHome()

    await screen.findByRole('region', { name: 'Your numbers' })

    expect(screen.queryByText('Practice Data Structures')).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Today' })).not.toBeInTheDocument()
  })
})
