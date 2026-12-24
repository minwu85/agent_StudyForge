import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, Link } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as mistakesApi from '../../services/mistakesApi'
import type { OpenMistake, OpenMistakesResponse } from '../../types/Mistakes'
import type { QuizPublic } from '../../types/Quiz'
import { Mistakes } from './Mistakes'
import { deferred } from '../../test/deferred'

vi.mock('../../services/mistakesApi', () => ({ getMistakes: vi.fn(), practiceMistakes: vi.fn() }))
const getMistakes = vi.mocked(mistakesApi.getMistakes)
const practiceMistakes = vi.mocked(mistakesApi.practiceMistakes)

function mistake(id: number, topic: string, overrides: Partial<OpenMistake> = {}): OpenMistake {
  return {
    question: {
      id, topic, question_text: `Question ${id}?`, option_a: `Alpha ${id}`, option_b: `Bravo ${id}`,
      option_c: `Charlie ${id}`, option_d: `Delta ${id}`, difficulty: 'easy', correct_answer: 'A',
      explanation: `Because ${id}.`, source_document_id: null,
    },
    times_wrong: 1, last_selected_answer: 'B', last_wrong_at: '2026-12-01T10:00:00Z', ...overrides,
  }
}

const ALL: OpenMistakesResponse = {
  total: 3,
  topics: [{ topic: 'Databases', count: 2 }, { topic: 'Networks', count: 1 }],
  items: [mistake(1, 'Databases'), mistake(2, 'Networks'), mistake(3, 'Databases', { times_wrong: 3, last_selected_answer: null })],
}
const DATABASES: OpenMistakesResponse = { ...ALL, items: [ALL.items[0], ALL.items[2]] }

const QUIZ = { id: 55, status: 'in_progress', quiz_questions: [] } as unknown as QuizPublic

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/mistakes']}>
      <Routes>
        <Route path="/mistakes" element={<Mistakes />} />
        <Route path="/quiz/:quizId" element={<p>Exam page</p>} />
      </Routes>
    </MemoryRouter>,
  )

beforeEach(() => {
  getMistakes.mockReset()
  practiceMistakes.mockReset()
  getMistakes.mockResolvedValue(ALL)
  practiceMistakes.mockResolvedValue(QUIZ)
})

describe('Mistakes page', () => {
  it('lists each open mistake with the question, your last answer, the right answer and the explanation', async () => {
    renderPage()
    const first = (await screen.findAllByRole('listitem'))[0]

    expect(first).toHaveTextContent('Question 1?')
    expect(first).toHaveTextContent('Your last answer: B. Bravo 1')
    expect(first).toHaveTextContent('Correct answer: A. Alpha 1')
    expect(first).toHaveTextContent('Because 1.')
    expect(first).toHaveTextContent('Databases')
  })

  it('says how often a question was missed, in the singular and the plural', async () => {
    renderPage()
    const rows = await screen.findAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('Wrong once')
    expect(rows[2]).toHaveTextContent('Wrong 3 times')
  })

  it('says so when the question was left blank, instead of printing "null"', async () => {
    renderPage()
    const blank = (await screen.findAllByRole('listitem'))[2]
    expect(blank).toHaveTextContent('You left this one blank last time.')
    expect(blank).not.toHaveTextContent('null')
    expect(blank).not.toHaveTextContent('Your last answer')
  })

  it('shows a chip per topic with its count, and the total under All', async () => {
    renderPage()
    await screen.findAllByRole('listitem')
    expect(screen.getByRole('button', { name: 'All (3)' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Databases (2)' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Networks (1)' })).toBeInTheDocument()
  })

  it('filters by topic by asking the server, and keeps the other chips on screen', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByRole('listitem')

    getMistakes.mockResolvedValueOnce(DATABASES)
    await user.click(screen.getByRole('button', { name: 'Databases (2)' }))

    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2))
    expect(getMistakes).toHaveBeenLastCalledWith('Databases')
    expect(screen.getByRole('button', { name: 'Databases (2)' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Networks (1)' })).toBeInTheDocument()
  })

  it('asks for everything with no topic at first', async () => {
    renderPage()
    await screen.findAllByRole('listitem')
    expect(getMistakes).toHaveBeenCalledWith(undefined)
  })

  it('offers to practise up to ten, and starts the exam when clicked', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Practice 3 questions' }))

    expect(practiceMistakes).toHaveBeenCalledWith({ topic: null, question_count: 10 })
    expect(await screen.findByText('Exam page')).toBeInTheDocument()
  })

  it('caps the practice size at ten however many mistakes there are', async () => {
    getMistakes.mockResolvedValue({ ...ALL, total: 14, items: Array.from({ length: 14 }, (_, i) => mistake(i + 1, 'Databases')) })
    renderPage()
    expect(await screen.findByRole('button', { name: 'Practice 10 questions' })).toBeInTheDocument()
  })

  it('uses the singular for a single mistake', async () => {
    getMistakes.mockResolvedValue({ total: 1, topics: [{ topic: 'Databases', count: 1 }], items: [mistake(1, 'Databases')] })
    renderPage()
    expect(await screen.findByRole('button', { name: 'Practice 1 question' })).toBeInTheDocument()
    expect(screen.getByText(/1 question to review/)).toBeInTheDocument()
  })

  it('practises only the chosen topic', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByRole('listitem')
    getMistakes.mockResolvedValueOnce(DATABASES)
    await user.click(screen.getByRole('button', { name: 'Databases (2)' }))
    await user.click(await screen.findByRole('button', { name: 'Practice 2 questions' }))

    expect(practiceMistakes).toHaveBeenCalledWith({ topic: 'Databases', question_count: 10 })
  })

  it('disables the button while the quiz is being made, so it cannot be started twice', async () => {
    const user = userEvent.setup()
    practiceMistakes.mockReturnValue(new Promise(() => undefined))
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Practice 3 questions' }))

    expect(screen.getByRole('button', { name: 'Starting…' })).toBeDisabled()
    expect(practiceMistakes).toHaveBeenCalledTimes(1)
  })

  it('keeps the list and shows an alert when the practice quiz cannot be made, and a retry works', async () => {
    const user = userEvent.setup()
    practiceMistakes.mockRejectedValueOnce(new Error('offline'))
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Practice 3 questions' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not start the practice quiz/)
    expect(screen.getAllByRole('listitem')).toHaveLength(3)

    await user.click(screen.getByRole('button', { name: 'Practice 3 questions' }))
    expect(await screen.findByText('Exam page')).toBeInTheDocument()
  })

  it('congratulates, and links to a quiz, when there is nothing to review', async () => {
    getMistakes.mockResolvedValue({ total: 0, topics: [], items: [] })
    renderPage()
    expect(await screen.findByText('Nothing to review. Nicely done.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Take a quiz' })).toHaveAttribute('href', '/quiz/setup')
    expect(screen.queryByRole('button', { name: /Practice/ })).not.toBeInTheDocument()
  })

  it('shows an alert, not the all-clear, when the mistakes cannot be loaded', async () => {
    getMistakes.mockRejectedValue(new Error('offline'))
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not load your mistakes/)
    expect(screen.queryByText('Nothing to review. Nicely done.')).not.toBeInTheDocument()
  })

  it('hides the old list while a new topic loads', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByRole('listitem')

    getMistakes.mockReturnValueOnce(new Promise(() => undefined))
    await user.click(screen.getByRole('button', { name: 'Networks (1)' }))

    expect(screen.getByText('Loading your mistakes…')).toBeInTheDocument()
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
  })

  it('ignores a slow answer for a topic the student has already left', async () => {
    const user = userEvent.setup()
    let resolveSlow: (value: OpenMistakesResponse) => void = () => undefined
    renderPage()
    await screen.findAllByRole('listitem')

    getMistakes.mockReturnValueOnce(new Promise((resolve) => (resolveSlow = resolve)))
    await user.click(screen.getByRole('button', { name: 'Networks (1)' }))
    getMistakes.mockResolvedValueOnce(DATABASES)
    await user.click(screen.getByRole('button', { name: 'Databases (2)' }))
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2))

    await act(async () => resolveSlow({ ...ALL, items: [mistake(9, 'Networks', { question: { ...mistake(9, 'Networks').question, question_text: 'Slow answer?' } })] }))

    expect(screen.queryByText('Slow answer?')).not.toBeInTheDocument()
    expect(within(screen.getAllByRole('listitem')[0]).getByText('Question 1?')).toBeInTheDocument()
  })

  it('says which topic has nothing when a filtered list is empty', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByRole('listitem')
    getMistakes.mockResolvedValueOnce({ ...ALL, items: [] })
    await user.click(screen.getByRole('button', { name: 'Networks (1)' }))
    expect(await screen.findByText('No open mistakes in Networks.')).toBeInTheDocument()
  })
})

describe('Mistakes page: leaving while it waits', () => {
  it('does not pull you back to a practice quiz that arrives after you have gone', async () => {
    const user = userEvent.setup({ delay: null })
    const slow = deferred<QuizPublic>()
    practiceMistakes.mockReturnValue(slow.promise)
    render(
      <MemoryRouter initialEntries={['/mistakes']}>
        <Link to="/elsewhere">leave</Link>
        <Routes>
          <Route path="/mistakes" element={<Mistakes />} />
          <Route path="/quiz/:quizId" element={<p>Exam page</p>} />
          <Route path="/elsewhere" element={<p>Elsewhere</p>} />
        </Routes>
      </MemoryRouter>,
    )

    await user.click(await screen.findByRole('button', { name: 'Practice 3 questions' }))
    await user.click(screen.getByRole('link', { name: 'leave' }))
    await act(async () => slow.resolve(QUIZ))

    expect(screen.getByText('Elsewhere')).toBeInTheDocument()
  })
})
