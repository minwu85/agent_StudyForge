import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as planApi from '../../services/planApi'
import { plan, task } from '../../test/planData'
import type { PlanResponse } from '../../types/Plan'
import { Plan } from './Plan'

vi.mock('../../services/planApi', () => ({ getPlan: vi.fn() }))
const getPlan = vi.mocked(planApi.getPlan)

beforeEach(() => {
  getPlan.mockReset()
})

async function shown(response: PlanResponse) {
  getPlan.mockResolvedValue(response)
  render(
    <MemoryRouter>
      <Plan />
    </MemoryRouter>,
  )
  return screen.findByRole('region', { name: 'To do today' })
}

describe('Study plan page', () => {
  it('lists the tasks in the order given, each with its reason, level and a way to start', async () => {
    const todo = await shown(
      plan({
        tasks: [
          task({ kind: 'mistakes', title: 'Fix your mistakes', reason: '3 questions.', link: '/mistakes', level_name: null, difficulty: null }),
          task(),
          task({ kind: 'new', title: 'Start Heaps', link: '/quiz/setup?topic=Heaps', level_name: 'Advanced', difficulty: null }),
        ],
      }),
    )

    const items = within(todo).getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual([
      'Fix your mistakes3 questions.Start ',
      'Review DatabasesYou got 2 of 5 right yesterday, so it comes back soon.Beginner level · easy questionsStart ',
      'Start HeapsYou got 2 of 5 right yesterday, so it comes back soon.Advanced levelStart ',
    ])
    expect(within(todo).getByRole('link', { name: 'Start: Review Databases' })).toHaveAttribute(
      'href',
      '/quiz/setup?topic=Databases&difficulty=easy',
    )
    expect(within(todo).getByRole('link', { name: 'Start: Fix your mistakes' })).toHaveAttribute('href', '/mistakes')
  })

  it('says when nothing is due, and shows no empty sections', async () => {
    const todo = await shown(plan({ tasks: [] }))

    expect(todo).toHaveTextContent('Nothing is due today.')
    expect(within(todo).queryByRole('listitem')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Practised today' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Coming up' })).not.toBeInTheDocument()
  })

  it('shows what was practised today and what comes back when', async () => {
    await shown(
      plan({
        done_today: [{ topic: 'Heaps', correct: 4, answered: 5 }],
        upcoming: [
          { topic: 'Queues', due_in_days: 0, score_percentage: 40, level_name: null },
          { topic: 'Heaps', due_in_days: 1, score_percentage: 80, level_name: 'Competent' },
          { topic: 'Stacks', due_in_days: 4, score_percentage: 100, level_name: null },
        ],
      }),
    )

    expect(screen.getByRole('region', { name: 'Practised today' })).toHaveTextContent('Heaps4 of 5 right')
    const rows = within(screen.getByRole('region', { name: 'Coming up' })).getAllByRole('listitem')
    expect(rows.map((row) => row.textContent)).toEqual([
      'QueuesLast score 40%Due now',
      'HeapsLast score 80% · Competent levelTomorrow',
      'StacksLast score 100%In 4 days',
    ])
  })

  it('points a person with no level at where to get one, and not one who has it', async () => {
    await shown(plan({ has_level: false }))
    expect(screen.getByRole('link', { name: 'Find or choose your level' })).toHaveAttribute('href', '/skills')
  })

  it('does not mention levels to a person who has one', async () => {
    await shown(plan())
    expect(screen.queryByRole('link', { name: 'Find or choose your level' })).not.toBeInTheDocument()
  })

  it('says so when the plan cannot be loaded', async () => {
    getPlan.mockRejectedValue(new Error('offline'))
    render(
      <MemoryRouter>
        <Plan />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your study plan.')
    expect(screen.queryByRole('region', { name: 'To do today' })).not.toBeInTheDocument()
    expect(screen.queryByText('Working out your plan…')).not.toBeInTheDocument()
  })
})
