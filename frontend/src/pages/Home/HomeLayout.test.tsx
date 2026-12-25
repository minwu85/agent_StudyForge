import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as dashboardApi from '../../services/dashboardApi'
import * as planApi from '../../services/planApi'
import * as preferenceApi from '../../services/preferenceApi'
import * as skillApi from '../../services/skillApi'
import { deferred } from '../../test/deferred'
import { skills } from '../../test/skillData'
import type { DashboardResponse } from '../../types/Dashboard'
import type { DashboardPreferences, WidgetId } from '../../types/Preferences'
import { Home } from './Home'

vi.mock('../../services/dashboardApi', () => ({ getDashboard: vi.fn() }))
vi.mock('../../services/planApi', () => ({ getPlan: vi.fn() }))
vi.mock('../../services/preferenceApi', () => ({
  getDashboardPreferences: vi.fn(),
  saveDashboardPreferences: vi.fn(),
  getDailyGoal: vi.fn(),
  saveDailyGoal: vi.fn(),
}))
vi.mock('../../services/skillApi', () => ({ getSkills: vi.fn(), setOverallLevel: vi.fn(), skipPlacement: vi.fn(), markEventsSeen: vi.fn() }))

const getDashboard = vi.mocked(dashboardApi.getDashboard)
const getPlan = vi.mocked(planApi.getPlan)
const getPreferences = vi.mocked(preferenceApi.getDashboardPreferences)
const savePreferences = vi.mocked(preferenceApi.saveDashboardPreferences)
const getSkills = vi.mocked(skillApi.getSkills)
const getDailyGoal = vi.mocked(preferenceApi.getDailyGoal)

const STANDARD: WidgetId[] = ['numbers', 'recent', 'goal', 'activity', 'material', 'jump']

const layout = (ids: WidgetId[] = STANDARD, hidden: WidgetId[] = []) =>
  ids.map((id) => ({ id, visible: !hidden.includes(id) }))

const preferences = (overrides: Partial<DashboardPreferences> = {}): DashboardPreferences => ({
  welcome_note: null,
  widgets: layout(),
  ...overrides,
})

const dashboard: DashboardResponse = {
  total_quizzes: 3, average_score_percentage: 66.7, best_score_percentage: 90, streak_days: 4,
  quizzes_this_week: 2, questions_in_bank: 50, documents_ready: 2, open_mistakes: 4, in_progress: null,
  recent_quizzes: [],
  activity: Array.from({ length: 14 }, (_, i) => ({ date: `2026-11-${String(10 + i)}`, quizzes: 0 })),
  next_step: { kind: 'practice_weak', title: 'Practice Data Structures', description: 'Weakest.', link: '/quiz/setup' },
}

const renderHome = () => render(<MemoryRouter><Home /></MemoryRouter>)
const shown = () => [...document.querySelectorAll<HTMLElement>('[data-widget]')].map((el) => el.dataset.widget)
const banner = () => screen.getByRole('region', { name: 'Welcome' })
const customiseButton = () => screen.findByRole('button', { name: 'Customise' })

beforeEach(() => {
  window.localStorage.clear()
  getDashboard.mockReset().mockResolvedValue(dashboard)
  getPlan.mockReset().mockRejectedValue(new Error('no plan'))
  getPreferences.mockReset().mockResolvedValue(preferences())
  getDailyGoal.mockReset().mockResolvedValue({ daily_goal: null })
  savePreferences.mockReset().mockImplementation(async (update) => update)
  getSkills.mockReset().mockResolvedValue(skills({ placement: { status: 'completed', run_id: null } }))
})

describe('Home: the arranged layout', () => {
  it('shows every widget in the standard order when nothing has been changed', async () => {
    renderHome()
    await customiseButton()
    expect(shown()).toEqual(STANDARD)
  })

  it('follows the saved order and leaves out what is hidden', async () => {
    getPreferences.mockResolvedValue(
      preferences({ widgets: layout(['jump', 'material', 'numbers', 'recent', 'goal', 'activity'], ['goal', 'recent']) }),
    )
    renderHome()
    await customiseButton()

    expect(shown()).toEqual(['jump', 'material', 'numbers', 'activity'])
    expect(screen.queryByRole('region', { name: 'Daily goal' })).not.toBeInTheDocument()
    expect(screen.queryByText('Recent quizzes')).not.toBeInTheDocument()
  })

  it('says how to bring cards back when all are hidden', async () => {
    getPreferences.mockResolvedValue(preferences({ widgets: layout(STANDARD, STANDARD) }))
    renderHome()

    expect(await screen.findByText(/Everything is hidden/)).toBeInTheDocument()
    expect(shown()).toEqual([])
  })

  it('shows the welcome note in the banner, as text and never as markup', async () => {
    getPreferences.mockResolvedValue(preferences({ welcome_note: 'Exams on the 3rd <b>!</b>' }))
    renderHome()

    expect(await within(banner()).findByText('Exams on the 3rd <b>!</b>')).toBeInTheDocument()
    expect(banner().querySelector('b')).toBeNull()
  })

  it.each([
    ['the saved layout', () => getPreferences],
    ['the levels', () => getSkills],
    ['the numbers', () => getDashboard],
    ['the daily goal', () => getDailyGoal],
  ])('puts no cards on the page until %s has answered, so nothing rearranges', async (_, mock) => {
    const gate = deferred<never>()
    mock().mockReturnValue(gate.promise)
    renderHome()
    await waitFor(() => expect(getPlan).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(screen.getByRole('status', { name: 'Loading your dashboard' })).toBeInTheDocument()
    expect(shown()).toEqual([])
  })

  it('holds the banner while the plan loads instead of showing a suggestion that will be replaced', async () => {
    getPlan.mockReturnValue(deferred<never>().promise)
    renderHome()
    await customiseButton()

    expect(within(banner()).queryByText('Practice Data Structures')).not.toBeInTheDocument()
    expect(within(banner()).queryByRole('link', { name: 'Start a New Quiz' })).not.toBeInTheDocument()
  })

  it('shows the standard layout, and no way to overwrite the saved one, when it cannot be read', async () => {
    getPreferences.mockRejectedValue(new Error('offline'))
    renderHome()

    expect(await screen.findByText(/saved layout could not be loaded/)).toBeInTheDocument()
    expect(shown()).toEqual(STANDARD)
    expect(screen.queryByRole('button', { name: 'Customise' })).not.toBeInTheDocument()
  })

  it('still offers the section links, even hidden ones, when the numbers cannot be loaded', async () => {
    getDashboard.mockRejectedValue(new Error('offline'))
    getPreferences.mockResolvedValue(preferences({ widgets: layout(STANDARD, ['jump']) }))
    renderHome()

    expect(await screen.findByRole('region', { name: 'All sections' })).toBeInTheDocument()
    expect(shown()).toEqual(['jump'])
    expect(screen.queryByRole('button', { name: 'Customise' })).not.toBeInTheDocument()
  })
})

describe('Home: customising', () => {
  const open = async () => {
    const user = userEvent.setup({ delay: null })
    renderHome()
    await user.click(await customiseButton())
    return user
  }
  const panel = () => screen.getByRole('region', { name: 'Customise your dashboard' })
  const note = () => within(panel()).getByRole('textbox', { name: 'Welcome note' })
  const button = (name: string) => within(panel()).getByRole('button', { name })
  const show = (title: string) => within(panel()).getByRole('checkbox', { name: `Show ${title}` })
  const listed = () => within(panel()).getAllByRole('listitem').map((li) => li.querySelector('label')?.textContent)

  it('opens with the saved choices, the note focused and the button out of the way', async () => {
    getPreferences.mockResolvedValue(preferences({ welcome_note: 'Hello', widgets: layout(STANDARD, ['activity']) }))
    await open()

    expect(note()).toHaveValue('Hello')
    expect(note()).toHaveFocus()
    expect(note()).toHaveAttribute('maxlength', '280')
    expect(panel()).toHaveTextContent('5/280')
    expect(listed()).toEqual(['Your numbers', 'Recent quizzes', "Today's goal", 'Last 14 days', 'Your material', 'Jump to'])
    expect(show('Last 14 days')).not.toBeChecked()
    expect(show('Your numbers')).toBeChecked()
    expect(button('Move Your numbers up')).toBeDisabled()
    expect(button('Move Jump to down')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Customise' })).toBeDisabled()
  })

  it('moves a widget, keeps focus with it and says where it went', async () => {
    const user = await open()

    await user.click(button('Move Your material up'))

    expect(listed()?.[3]).toBe('Your material')
    expect(button('Move Your material up')).toHaveFocus()
    expect(within(panel()).getByRole('status')).toHaveTextContent('Your material is now 4 of 6')
    expect(shown()).toEqual(STANDARD) // the page changes on Save
  })

  it('gives focus to the other arrow when a widget reaches the end', async () => {
    const user = await open()

    await user.click(button('Move Recent quizzes up'))

    expect(button('Move Recent quizzes up')).toBeDisabled()
    expect(button('Move Recent quizzes down')).toHaveFocus()
  })

  it('saves the note and the layout together, then closes and returns focus', async () => {
    const user = await open()
    await user.type(note(), '  Keep going  ')
    await user.click(show('Your numbers'))
    await user.click(button('Move Jump to up'))

    await user.click(button('Save'))

    const widgets = layout(['numbers', 'recent', 'goal', 'activity', 'jump', 'material'], ['numbers'])
    expect(savePreferences).toHaveBeenCalledExactlyOnceWith({ welcome_note: 'Keep going', widgets })
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Customise your dashboard' })).not.toBeInTheDocument())
    expect(shown()).toEqual(['recent', 'goal', 'activity', 'jump', 'material'])
    expect(within(banner()).getByText('Keep going')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Customise' })).toHaveFocus()
  })

  it('sends no note rather than an empty one', async () => {
    getPreferences.mockResolvedValue(preferences({ welcome_note: 'old' }))
    const user = await open()
    await user.clear(note())

    await user.click(button('Save'))

    expect(savePreferences.mock.calls[0][0].welcome_note).toBeNull()
  })

  it('throws the edit away on Cancel', async () => {
    const user = await open()
    await user.type(note(), 'draft')
    await user.click(show('Jump to'))

    await user.click(button('Cancel'))

    expect(savePreferences).not.toHaveBeenCalled()
    expect(shown()).toEqual(STANDARD)
    expect(screen.getByRole('button', { name: 'Customise' })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Customise' }))
    expect(note()).toHaveValue('')
    expect(show('Jump to')).toBeChecked()
  })

  it('cannot be saved twice or cancelled while it is saving', async () => {
    const gate = deferred<DashboardPreferences>()
    savePreferences.mockReturnValue(gate.promise)
    const user = await open()

    await user.dblClick(button('Save'))

    expect(savePreferences).toHaveBeenCalledTimes(1)
    expect(button('Saving…')).toBeDisabled()
    expect(button('Cancel')).toBeDisabled()
  })

  it('keeps the edit and says so when saving fails, and can try again', async () => {
    savePreferences.mockRejectedValueOnce(new Error('offline'))
    const user = await open()
    await user.type(note(), 'kept')

    await user.click(button('Save'))

    expect(await within(panel()).findByRole('alert')).toHaveTextContent('Could not save')
    expect(note()).toHaveValue('kept')
    await user.click(button('Save'))
    expect(await within(banner()).findByText('kept')).toBeInTheDocument()
  })

  it('puts the standard layout back without touching the note', async () => {
    getPreferences.mockResolvedValue(
      preferences({ welcome_note: 'mine', widgets: layout(['jump', 'numbers', 'recent', 'goal', 'activity', 'material'], ['goal']) }),
    )
    const user = await open()

    await user.click(button('Standard layout'))
    await user.click(button('Save'))

    expect(savePreferences).toHaveBeenCalledExactlyOnceWith({ welcome_note: 'mine', widgets: layout() })
  })
})
