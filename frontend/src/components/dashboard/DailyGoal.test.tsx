import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MAX_GOAL } from '../../lib/dailyGoal'
import { useDailyGoal } from '../../lib/useDailyGoal'
import * as preferenceApi from '../../services/preferenceApi'
import { deferred } from '../../test/deferred'
import { DailyGoal } from './DailyGoal'

vi.mock('../../services/preferenceApi', () => ({ getDailyGoal: vi.fn(), saveDailyGoal: vi.fn() }))
const getDailyGoal = vi.mocked(preferenceApi.getDailyGoal)
const saveDailyGoal = vi.mocked(preferenceApi.saveDailyGoal)

/** The card as Home wires it up, on top of the real hook. */
function Card({ done }: { done: number }) {
  const daily = useDailyGoal()
  return daily.goal === null ? <p>loading</p> : <DailyGoal done={done} daily={{ ...daily, goal: daily.goal }} />
}

const withGoal = (goal: number | null) => getDailyGoal.mockResolvedValue({ daily_goal: goal })
const raise = () => screen.getByRole('button', { name: 'Raise daily goal' })
const lower = () => screen.getByRole('button', { name: 'Lower daily goal' })

beforeEach(() => {
  window.localStorage.clear()
  getDailyGoal.mockReset()
  saveDailyGoal.mockReset().mockImplementation(async (goal) => ({ daily_goal: goal }))
  withGoal(null)
})

const offset = () => Number(screen.getByTestId('goal-ring').getAttribute('stroke-dashoffset'))
const full = 2 * Math.PI * 30

describe('DailyGoal', () => {
  it('starts at one quiz a day and says what is left', async () => {
    render(<Card done={0} />)
    expect(await screen.findByText('0/1')).toBeInTheDocument()
    expect(screen.getByText('1 more quiz to go today.')).toBeInTheDocument()
    expect(offset()).toBeCloseTo(full)
  })

  it('fills the ring in proportion to the quizzes done', async () => {
    withGoal(4)
    render(<Card done={1} />)
    expect(await screen.findByText('1/4')).toBeInTheDocument()
    expect(screen.getByText('3 more quizzes to go today.')).toBeInTheDocument()
    expect(offset()).toBeCloseTo(full * 0.75)
  })

  it('celebrates quietly when the goal is reached, and the ring never runs past full', async () => {
    withGoal(2)
    render(<Card done={5} />)
    expect(await screen.findByText('Goal reached. Well done.')).toBeInTheDocument()
    expect(screen.getByText('5/2')).toBeInTheDocument()
    expect(offset()).toBeCloseTo(0)
  })

  it('counts the goal as reached the moment the last quiz is done, not one later', async () => {
    withGoal(2)
    render(<Card done={2} />)
    expect(await screen.findByText('Goal reached. Well done.')).toBeInTheDocument()
    expect(offset()).toBeCloseTo(0)
  })

  it('raises and lowers the goal, and saves each change on the account', async () => {
    const user = userEvent.setup()
    render(<Card done={0} />)
    await screen.findByText('0/1')

    await user.click(raise())
    await user.click(raise())
    expect(screen.getByText('Goal: 3 quizzes a day')).toBeInTheDocument()
    await user.click(lower())

    expect(screen.getByText('Goal: 2 quizzes a day')).toBeInTheDocument()
    await vi.waitFor(() => expect(saveDailyGoal.mock.calls).toEqual([[2], [3], [2]]))
    expect(window.localStorage.length).toBe(0)
  })

  it('cannot go below one', async () => {
    render(<Card done={0} />)
    await screen.findByText('0/1')
    expect(lower()).toBeDisabled()
  })

  it('cannot go above the maximum', async () => {
    withGoal(MAX_GOAL)
    render(<Card done={0} />)
    await screen.findByText(`0/${MAX_GOAL}`)
    expect(raise()).toBeDisabled()
  })

  it('goes back to the saved goal, and says so, when a change cannot be saved', async () => {
    const user = userEvent.setup()
    withGoal(3)
    saveDailyGoal.mockRejectedValue(new Error('offline'))
    render(<Card done={0} />)
    await screen.findByText('0/3')

    await user.click(raise())

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save your goal')
    expect(screen.getByText('0/3')).toBeInTheDocument()
  })

  it('does not jump back for an earlier failure when a later change is on its way', async () => {
    const user = userEvent.setup()
    let failFirst!: (error: Error) => void
    const first = new Promise<never>((_, reject) => {
      failFirst = reject
    })
    const second = deferred<{ daily_goal: number }>()
    saveDailyGoal.mockReturnValueOnce(first).mockReturnValueOnce(second.promise)
    render(<Card done={0} />)
    await screen.findByText('0/1')

    await user.click(raise())
    await user.click(raise())
    failFirst(new Error('blip')) // only after the second click
    await vi.waitFor(() => expect(saveDailyGoal).toHaveBeenCalledTimes(2))

    expect(screen.getByText('0/3')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    second.resolve({ daily_goal: 3 })
  })

  it('cannot be changed when it could not be loaded, so nothing is overwritten blind', async () => {
    getDailyGoal.mockRejectedValue(new Error('offline'))
    render(<Card done={0} />)

    expect(await screen.findByText(/could not be loaded/)).toBeInTheDocument()
    expect(raise()).toBeDisabled()
    expect(lower()).toBeDisabled()
  })
})
