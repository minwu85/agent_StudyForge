import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as dashboardApi from '../../services/dashboardApi'
import * as quizApi from '../../services/quizApi'
import type { QuizHistoryItem, QuizHistoryResponse } from '../../types/Dashboard'
import { History } from './History'

vi.mock('../../services/dashboardApi', () => ({ getHistory: vi.fn() }))
vi.mock('../../services/quizApi', () => ({ getTopics: vi.fn() }))

const getHistory = vi.mocked(dashboardApi.getHistory)
const getTopics = vi.mocked(quizApi.getTopics)

const item = (id: number, overrides: Partial<QuizHistoryItem> = {}): QuizHistoryItem => ({
  id, topic: 'Databases', difficulty: 'easy', week_ids: null, question_count: 10, time_limit_minutes: null,
  status: 'completed', correct_count: 8, score_percentage: 80, started_at: '2026-12-01T10:00:00Z',
  completed_at: '2026-12-01T10:12:00Z', time_taken_seconds: 720, ...overrides,
})

const page = (items: QuizHistoryItem[], total = items.length): QuizHistoryResponse => ({ total, items })
const renderPage = () => render(<MemoryRouter><History /></MemoryRouter>)

beforeEach(() => {
  getHistory.mockReset()
  getTopics.mockReset()
  getHistory.mockResolvedValue(page([item(2), item(1, { topic: null, score_percentage: 30, correct_count: 3 })]))
  getTopics.mockResolvedValue([
    { topic: 'Databases', question_count: 6, difficulties: ['easy'] },
    { topic: 'Python Basics', question_count: 8, difficulties: ['easy'] },
  ])
})

describe('History page', () => {
  it('lists each quiz with its score, size and time', async () => {
    renderPage()
    const first = (await screen.findAllByRole('listitem'))[0]

    expect(first).toHaveTextContent('Databases')
    expect(first).toHaveTextContent('80%')
    expect(first).toHaveTextContent('8 of 10 correct')
    expect(first).toHaveTextContent('10 questions')
    expect(first).toHaveTextContent('12 min')
    expect(screen.getByText('Showing 2 of 2')).toBeInTheDocument()
  })

  it('names a quiz with no topic "Mixed topics"', async () => {
    renderPage()
    expect(await screen.findByText('Mixed topics')).toBeInTheDocument()
  })

  it('completed quizzes link to Review and to a Retake pre-filled with the same topic and difficulty', async () => {
    renderPage()
    const first = (await screen.findAllByRole('listitem'))[0]

    expect(within(first).getByRole('link', { name: 'Review' })).toHaveAttribute('href', '/results/2')
    expect(within(first).getByRole('link', { name: 'Retake' })).toHaveAttribute('href', '/quiz/setup?topic=Databases&difficulty=easy')
  })

  it('a retake of a mixed quiz does not invent a topic', async () => {
    renderPage()
    const second = (await screen.findAllByRole('listitem'))[1]
    expect(within(second).getByRole('link', { name: 'Retake' })).toHaveAttribute('href', '/quiz/setup?difficulty=easy')
  })

  it('an unfinished quiz offers Resume, and has no score', async () => {
    getHistory.mockResolvedValue(page([item(5, { status: 'in_progress', score_percentage: null, correct_count: null, completed_at: null, time_taken_seconds: null })]))
    renderPage()
    const row = (await screen.findAllByRole('listitem'))[0]

    expect(within(row).getByRole('link', { name: 'Resume' })).toHaveAttribute('href', '/quiz/5')
    expect(row).toHaveTextContent('In progress')
    expect(within(row).queryByRole('link', { name: 'Review' })).not.toBeInTheDocument()
    expect(row).not.toHaveTextContent('%')
  })

  it('asks for the first page of ten, with no filters', async () => {
    renderPage()
    await screen.findAllByRole('listitem')
    expect(getHistory).toHaveBeenCalledWith({ status: undefined, topic: '', limit: 10, offset: 0 })
  })

  it('filters by status and by topic, starting again from the top each time', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByRole('listitem')

    await user.selectOptions(screen.getByLabelText('Show'), 'completed')
    await waitFor(() => expect(getHistory).toHaveBeenLastCalledWith({ status: 'completed', topic: '', limit: 10, offset: 0 }))

    await user.selectOptions(screen.getByLabelText('Topic'), 'Python Basics')
    await waitFor(() =>
      expect(getHistory).toHaveBeenLastCalledWith({ status: 'completed', topic: 'Python Basics', limit: 10, offset: 0 }),
    )
  })

  it('offers every topic in the bank in the topic filter', async () => {
    renderPage()
    await screen.findAllByRole('listitem')
    const options = within(screen.getByLabelText('Topic')).getAllByRole('option').map((o) => o.textContent)
    expect(options).toEqual(['Any topic', 'Databases', 'Python Basics'])
  })

  it('hides the topic filter, but keeps the list, if the topics cannot be loaded', async () => {
    getTopics.mockRejectedValue(new Error('offline'))
    renderPage()
    await screen.findAllByRole('listitem')
    expect(screen.queryByLabelText('Topic')).not.toBeInTheDocument()
  })

  it('shows a first-time message with a link to start a quiz', async () => {
    getHistory.mockResolvedValue(page([]))
    renderPage()
    expect(await screen.findByText('You have not taken a quiz yet.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Start a quiz' })).toHaveAttribute('href', '/quiz/setup')
  })

  it('says the filters match nothing, rather than that no quiz was ever taken', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByRole('listitem')

    getHistory.mockResolvedValue(page([]))
    await user.selectOptions(screen.getByLabelText('Show'), 'in_progress')

    expect(await screen.findByText('No quizzes match these filters.')).toBeInTheDocument()
  })

  it('loads the next page when asked, adds it to the list and hides the button at the end', async () => {
    const user = userEvent.setup()
    getHistory.mockResolvedValueOnce(page([item(3), item(2)], 3))
    renderPage()
    await screen.findAllByRole('listitem')
    expect(screen.getByText('Showing 2 of 3')).toBeInTheDocument()

    getHistory.mockResolvedValueOnce(page([item(1)], 3))
    await user.click(screen.getByRole('button', { name: 'Load more' }))

    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(3))
    expect(getHistory).toHaveBeenLastCalledWith({ status: undefined, topic: '', limit: 10, offset: 2 })
    expect(screen.getByText('Showing 3 of 3')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
  })

  it('does not offer to load more when everything is already shown', async () => {
    renderPage()
    await screen.findAllByRole('listitem')
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
  })

  it('keeps the list and shows an alert when loading more fails, and a retry works', async () => {
    const user = userEvent.setup()
    getHistory.mockResolvedValueOnce(page([item(3), item(2)], 3))
    renderPage()
    await screen.findAllByRole('listitem')

    getHistory.mockRejectedValueOnce(new Error('offline'))
    await user.click(screen.getByRole('button', { name: 'Load more' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not load more/)
    expect(screen.getAllByRole('listitem')).toHaveLength(2)

    getHistory.mockResolvedValueOnce(page([item(1)], 3))
    await user.click(screen.getByRole('button', { name: 'Load more' }))
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(3))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows an alert, not an empty-state message, when the first load fails', async () => {
    getHistory.mockRejectedValue(new Error('offline'))
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not load your quiz history/)
    expect(screen.queryByText('You have not taken a quiz yet.')).not.toBeInTheDocument()
  })

  it('recovers after a failure when a filter is changed', async () => {
    const user = userEvent.setup()
    getHistory.mockRejectedValueOnce(new Error('offline'))
    renderPage()
    await screen.findByRole('alert')

    await user.selectOptions(screen.getByLabelText('Show'), 'completed')

    expect(await screen.findAllByRole('listitem')).toHaveLength(2)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('ignores a slow answer for a filter the student has already left', async () => {
    const user = userEvent.setup()
    let resolveSlow: (value: QuizHistoryResponse) => void = () => undefined
    getHistory.mockResolvedValueOnce(page([item(1)]))
    renderPage()
    await screen.findAllByRole('listitem')

    getHistory.mockReturnValueOnce(new Promise((resolve) => (resolveSlow = resolve))) // "completed": slow
    await user.selectOptions(screen.getByLabelText('Show'), 'completed')
    getHistory.mockResolvedValueOnce(page([item(9, { topic: 'Fast answer' })])) // "in progress": quick
    await user.selectOptions(screen.getByLabelText('Show'), 'in_progress')
    await screen.findByText('Fast answer')

    await act(async () => resolveSlow(page([item(8, { topic: 'Slow answer' })])))

    expect(screen.queryByText('Slow answer')).not.toBeInTheDocument()
    expect(screen.getByText('Fast answer')).toBeInTheDocument()
  })

  it('ignores a "load more" that finishes after the filter changed', async () => {
    const user = userEvent.setup()
    let resolveMore: (value: QuizHistoryResponse) => void = () => undefined
    getHistory.mockResolvedValueOnce(page([item(3), item(2)], 3))
    renderPage()
    await screen.findAllByRole('listitem')

    getHistory.mockReturnValueOnce(new Promise((resolve) => (resolveMore = resolve)))
    await user.click(screen.getByRole('button', { name: 'Load more' }))
    expect(screen.getByRole('button', { name: 'Loading…' })).toBeDisabled()

    getHistory.mockResolvedValueOnce(page([item(7, { topic: 'Other list' })]))
    await user.selectOptions(screen.getByLabelText('Show'), 'completed')
    await screen.findByText('Other list')

    await act(async () => resolveMore(page([item(1, { topic: 'Late extra' })], 3)))

    expect(screen.queryByText('Late extra')).not.toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
  })

  it('shows "Loading" rather than the old list while a new filter is fetched', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByRole('listitem')

    getHistory.mockReturnValueOnce(new Promise(() => undefined)) // never answers
    await user.selectOptions(screen.getByLabelText('Show'), 'completed')

    expect(screen.getByText('Loading history…')).toBeInTheDocument()
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
  })

  it('ignores a late "load more" even if the student has gone back to the same filter since', async () => {
    const user = userEvent.setup()
    let resolveMore: (value: QuizHistoryResponse) => void = () => undefined
    getHistory.mockResolvedValueOnce(page([item(3), item(2)], 3))
    renderPage()
    await screen.findAllByRole('listitem')

    getHistory.mockReturnValueOnce(new Promise((resolve) => (resolveMore = resolve)))
    await user.click(screen.getByRole('button', { name: 'Load more' }))

    getHistory.mockResolvedValueOnce(page([item(7, { topic: 'Other list' })]))
    await user.selectOptions(screen.getByLabelText('Show'), 'completed')
    await screen.findByText('Other list')
    getHistory.mockResolvedValueOnce(page([item(3), item(2)], 3))
    await user.selectOptions(screen.getByLabelText('Show'), 'all')
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2))

    await act(async () => resolveMore(page([item(1, { topic: 'Late extra' })], 3)))

    expect(screen.queryByText('Late extra')).not.toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
  })
})
