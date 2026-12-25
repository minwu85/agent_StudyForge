/**
 * What each page says when something it needs cannot be loaded, or when there is nothing to show (0.26.0). The page is
 * drawn through the real route table; only the server is replaced.
 */
import { configure, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../App'
import { loadAllPages } from '../pages/lazyPages'
import { SERVER, server } from './fakeServer'

vi.mock('../services/api', async () => (await import('./fakeServer')).apiModule)

// Each check draws the whole app; with every file running at once that can take over the usual second.
configure({ asyncUtilTimeout: 5000 })

beforeAll(async () => {
  await loadAllPages()
}, 60_000)

beforeEach(() => {
  server.reset()
  localStorage.clear()
  sessionStorage.clear()
})

const at = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )

/** Words anywhere in the page, part of a line or all of it. */
const shows = (text: string) => screen.findAllByText(text, { exact: false })
const absent = (text: string) => expect(screen.queryAllByText(text, { exact: false })).toHaveLength(0)

/** Path, the address that fails, what the page says, and what it shows once "Try again" has worked. */
const FAILURES: [string, string, string, string][] = [
  ['/', '/dashboard', 'Could not load your dashboard', 'Recent quizzes'],
  ['/documents', '/courses', 'Could not load courses', 'notes.pdf'],
  ['/documents', '/documents', 'Could not load documents', 'notes.pdf'],
  ['/study', '/courses', 'Could not load courses', 'Intro to CS'],
  ['/assistant', '/courses', 'Could not load courses', 'Intro to CS'],
  ['/tutor', '/courses', 'Could not load courses', 'Week 1: Fundamentals'],
  ['/tutor', '/courses/1/weeks', 'Could not load the weeks', 'Week 1: Fundamentals'],
  ['/quiz/setup', '/courses', 'Could not load courses', 'Week 1: Fundamentals'],
  ['/quiz/setup', '/courses/1/weeks', 'Could not load the topics and weeks', 'Week 1: Fundamentals'],
  ['/quiz/setup', '/questions/topics', 'Could not load the topics and weeks', 'Databases (5)'],
  ['/topics', '/questions/topics/overview', 'Could not load the topics', 'Practice Databases'],
  ['/mistakes', '/mistakes', 'Could not load your mistakes', 'Correct answer:'],
  ['/coding', '/coding/questions', 'Could not load the problems', 'Write sum_even.'],
  ['/coding', '/coding/status', 'Could not load the problems', 'Write sum_even.'],
  ['/plan', '/plan', 'Could not load your study plan', 'Review Databases'],
  ['/history', '/history', 'Could not load your quiz history', 'Showing 1 of 1'],
  ['/progress', '/progress', 'Could not load progress', 'Score over time'],
  ['/skills', '/skills', 'Could not load your levels', 'By topic'],
  ['/messages', '/messages', 'Could not load your messages', 'Goal reached'],
  ['/settings', '/ai', 'Could not check AI answers', 'Use AI for my answers'],
  ['/settings', '/messages/settings', 'Could not load your message choices', 'When I reach my daily goal'],
  ['/settings', '/preferences/goal', 'Your goal could not be loaded', '3 quizzes a day'],
  ['/admin/users', '/admin/users', 'Could not load the accounts', 'Showing 1 of 1'],
  ['/quiz/7', '/quizzes/7', 'Could not load this quiz', 'Question 1 of 2'],
  ['/results/7', '/results/7', 'Could not load results for this quiz', 'By topic'],
]

describe('a failed load', () => {
  it.each(FAILURES)('%s without %s says so, and "Try again" brings the page', async (path, address, said, after) => {
    const user = userEvent.setup()
    server.down.set(address, 0)
    at(path)

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(said))
    expect(screen.getAllByRole('heading', { level: 1 }), 'the page keeps its heading').toHaveLength(1)

    server.down.delete(address)
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    await shows(after)
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument())
  })

  it('does not claim there are no documents, or accounts, when the list could not be loaded', async () => {
    server.down.set('/documents', 500)
    const documents = at('/documents')
    await shows('Could not load documents')
    absent('No documents uploaded yet')
    documents.unmount()

    server.down.set('/admin/users', 500)
    at('/admin/users')
    await shows('Could not load the accounts')
    absent('Showing 0 of 0')
  })

  it.each(['/quiz/7', '/results/7'])('%s for a quiz that is not there says that, and does not offer to try again', async (path) => {
    server.down.set(path === '/quiz/7' ? '/quizzes/7' : '/results/7', 404)
    at(path)

    await shows('There is no quiz with that number among yours')
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'See all your quizzes' })).toHaveAttribute('href', '/history')
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  })
})

describe('nothing to show', () => {
  it.each(['/study', '/assistant', '/tutor', '/documents', '/quiz/setup'])(
    '%s says that the server has no course',
    async (path) => {
      server.answers.set('/courses', [])
      at(path)
      await shows('No course has been set up on this server yet')
    },
  )

  it('does not say there are no documents while the list is still on its way', async () => {
    server.waiting.add('/documents')
    at('/documents')

    await shows('Loading your documents')
    absent('No documents uploaded yet')
  })

  it('says there are no documents once an empty list has arrived', async () => {
    server.answers.set('/documents', [])
    at('/documents')
    await shows('No documents uploaded yet')
  })

  it('says there are no coding problems', async () => {
    server.answers.set('/coding/questions', [])
    at('/coding')
    await shows('There are no coding problems on this server yet')
  })

  it('does not call no quizzes a score of nought', async () => {
    server.answers.set('/progress', { total_quizzes: 0, average_score_percentage: 0, score_trend: [], topic_accuracy: [] })
    server.answers.set('/memory/profile', { weak_topics: [], strong_topics: [], recommendation: null, recent_mistakes: [] })
    at('/progress')

    await shows('Your scores appear here once you have finished a quiz')
    expect(screen.queryByText('0%')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Take a quiz' })).toHaveAttribute('href', '/quiz/setup')
  })

  it('says why a quiz cannot be started when there are no questions', async () => {
    server.answers.set('/questions/topics', [])
    server.answers.set('/courses/1/weeks', [])
    at('/quiz/setup')

    await shows('There are no questions for this choice yet')
    expect(screen.getByRole('button', { name: 'Start Exam' })).toBeDisabled()
  })

  it('does not say that while the topics are still on their way', async () => {
    server.waiting.add('/questions/topics')
    at('/quiz/setup')

    await shows('Intro to CS')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Start Exam' })).toBeInTheDocument())
    absent('There are no questions for this choice yet')
  })
})

describe('trying again', () => {
  it('does not throw away code being written', async () => {
    const user = userEvent.setup()
    server.down.set('/coding/status', 0)
    at('/coding')
    const editor = await screen.findByRole('textbox', { name: 'Your code' })
    await user.clear(editor)
    await user.type(editor, 'my own work')

    server.down.delete('/coding/status')
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument())
    await new Promise((resolve) => setTimeout(resolve, 50))

    expect(screen.getByRole('textbox', { name: 'Your code' })).toHaveValue('my own work')
  })
})

describe('said, not only shown', () => {
  it('names each question of an exam with its state, and marks the current one', async () => {
    const user = userEvent.setup()
    at('/quiz/7')

    const first = await screen.findByRole('button', { name: 'Question 1, not answered' })
    expect(first).toHaveAttribute('aria-current', 'step')
    expect(screen.getByRole('button', { name: 'Question 2, not answered' })).not.toHaveAttribute('aria-current')

    await user.click(screen.getByRole('radio', { name: /Alpha 1/ }))
    await user.click(screen.getByRole('button', { name: 'Flag' }))

    expect(screen.getByRole('button', { name: 'Question 1, answered, flagged' })).toBeInTheDocument()
  })

  it.each([
    [1, 'Less than a minute left'],
    [5, ''],
  ])('with %i minute(s) on the clock, announces "%s"', async (minutes, said) => {
    const quiz = SERVER['/quizzes/7'] as object
    server.answers.set('/quizzes/7', { ...quiz, time_limit_minutes: minutes, started_at: new Date().toISOString() })
    at('/quiz/7')

    await screen.findByRole('button', { name: 'Question 1, not answered' })
    const live = document.querySelector('span[aria-live="polite"].sr-only')!
    expect(live.textContent).toBe(said)
  })

  it('gives the score chart its figures in words', async () => {
    at('/progress')
    expect(await screen.findByRole('img', { name: 'Score over time: 1 quiz, latest 50%, lowest 50%, highest 50%' })).toBeInTheDocument()
  })
})
