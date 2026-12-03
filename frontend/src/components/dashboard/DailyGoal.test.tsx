import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { GOAL_KEY, MAX_GOAL } from '../../lib/dailyGoal'
import { DailyGoal } from './DailyGoal'

beforeEach(() => window.localStorage.clear())

const offset = () => Number(screen.getByTestId('goal-ring').getAttribute('stroke-dashoffset'))
const full = 2 * Math.PI * 30

describe('DailyGoal', () => {
  it('starts at one quiz a day and says what is left', () => {
    render(<DailyGoal done={0} />)
    expect(screen.getByText('0/1')).toBeInTheDocument()
    expect(screen.getByText("1 more quiz to go today.")).toBeInTheDocument()
    expect(offset()).toBeCloseTo(full)
  })

  it('fills the ring in proportion to the quizzes done', () => {
    window.localStorage.setItem(GOAL_KEY, '4')
    render(<DailyGoal done={1} />)
    expect(screen.getByText('1/4')).toBeInTheDocument()
    expect(screen.getByText("3 more quizzes to go today.")).toBeInTheDocument()
    expect(offset()).toBeCloseTo(full * 0.75)
  })

  it('celebrates quietly when the goal is reached, and the ring never runs past full', () => {
    window.localStorage.setItem(GOAL_KEY, '2')
    render(<DailyGoal done={5} />)
    expect(screen.getByText('Goal reached. Well done.')).toBeInTheDocument()
    expect(screen.getByText('5/2')).toBeInTheDocument()
    expect(offset()).toBeCloseTo(0)
  })

  it('counts the goal as reached the moment the last quiz is done, not one later', () => {
    window.localStorage.setItem(GOAL_KEY, '2')
    render(<DailyGoal done={2} />)
    expect(screen.getByText('Goal reached. Well done.')).toBeInTheDocument()
    expect(offset()).toBeCloseTo(0)
  })

  it('raises and lowers the goal, and remembers it', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<DailyGoal done={0} />)

    await user.click(screen.getByRole('button', { name: 'Raise daily goal' }))
    await user.click(screen.getByRole('button', { name: 'Raise daily goal' }))
    expect(screen.getByText('Goal: 3 quizzes a day')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Lower daily goal' }))
    expect(screen.getByText('Goal: 2 quizzes a day')).toBeInTheDocument()
    expect(window.localStorage.getItem(GOAL_KEY)).toBe('2')

    unmount()
    render(<DailyGoal done={0} />)
    expect(screen.getByText('Goal: 2 quizzes a day')).toBeInTheDocument()
  })

  it('cannot go below one or above the maximum', async () => {
    const user = userEvent.setup()
    render(<DailyGoal done={0} />)
    expect(screen.getByRole('button', { name: 'Lower daily goal' })).toBeDisabled()

    window.localStorage.setItem(GOAL_KEY, String(MAX_GOAL))
    render(<DailyGoal done={0} />)
    const raise = screen.getAllByRole('button', { name: 'Raise daily goal' })[1]
    expect(raise).toBeDisabled()
    await user.click(raise)
    expect(window.localStorage.getItem(GOAL_KEY)).toBe(String(MAX_GOAL))
  })
})
