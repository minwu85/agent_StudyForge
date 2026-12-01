import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as quizApi from '../../services/quizApi'
import type { QuizPublic } from '../../types/Quiz'
import { Quiz } from './Quiz'

vi.mock('../../services/quizApi', () => ({ getQuiz: vi.fn(), submitQuiz: vi.fn() }))

const getQuiz = vi.mocked(quizApi.getQuiz)
const submitQuiz = vi.mocked(quizApi.submitQuiz)

function makeQuiz(overrides: Partial<QuizPublic> = {}): QuizPublic {
  const question = (id: number, text: string) => ({
    question_order: id - 1,
    selected_answer: null,
    flagged: false,
    question: {
      id,
      topic: 'Databases',
      question_text: text,
      option_a: `A${id}`,
      option_b: `B${id}`,
      option_c: `C${id}`,
      option_d: `D${id}`,
      difficulty: 'easy' as const,
    },
  })
  return {
    id: 7,
    topic: 'Databases',
    difficulty: null,
    week_ids: null,
    question_count: 3,
    time_limit_minutes: null,
    status: 'in_progress',
    started_at: '2026-12-01T00:00:00Z',
    quiz_questions: [question(1, 'First question?'), question(2, 'Second question?'), question(3, 'Third question?')],
    ...overrides,
  }
}

function renderQuiz() {
  return render(
    <MemoryRouter initialEntries={['/quiz/7']}>
      <Routes>
        <Route path="/quiz/:quizId" element={<Quiz />} />
        <Route path="/results/:quizId" element={<p>Results page</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  getQuiz.mockReset()
  submitQuiz.mockReset()
  getQuiz.mockResolvedValue(makeQuiz())
  submitQuiz.mockResolvedValue(makeQuiz({ status: 'completed' }))
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('Quiz page', () => {
  it('shows the first question with its four options', async () => {
    renderQuiz()

    expect(await screen.findByText('First question?')).toBeInTheDocument()
    expect(screen.getByText(/Question 1 of 3/)).toBeInTheDocument()
    for (const option of ['A1', 'B1', 'C1', 'D1']) expect(screen.getByText(option)).toBeInTheDocument()
  })

  it('submits every question, with null for the ones left unanswered, then goes to the results', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderQuiz()
    await screen.findByText('First question?')

    await user.click(screen.getByLabelText(/B1/))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByLabelText(/D3/))
    await user.click(screen.getByRole('button', { name: 'Submit Exam' }))

    expect(await screen.findByText('Results page')).toBeInTheDocument()
    expect(submitQuiz).toHaveBeenCalledWith(7, {
      answers: [
        { question_id: 1, selected_answer: 'B', flagged: false },
        { question_id: 2, selected_answer: null, flagged: false },
        { question_id: 3, selected_answer: 'D', flagged: false },
      ],
    })
  })

  it('includes flagged questions in the submission', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderQuiz()
    await screen.findByText('First question?')

    await user.click(screen.getByRole('button', { name: 'Flag' }))
    expect(screen.getByRole('button', { name: 'Flagged' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '3' })) // jump to the last question
    await user.click(screen.getByRole('button', { name: 'Submit Exam' }))

    await screen.findByText('Results page')
    expect(submitQuiz.mock.calls[0][1].answers[0]).toEqual({ question_id: 1, selected_answer: null, flagged: true })
  })

  it('asks before submitting with unanswered questions, and does nothing if the student says no', async () => {
    const user = userEvent.setup()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderQuiz()
    await screen.findByText('First question?')

    await user.click(screen.getByRole('button', { name: '3' }))
    await user.click(screen.getByRole('button', { name: 'Submit Exam' }))

    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('3 unanswered'))
    expect(submitQuiz).not.toHaveBeenCalled()
    expect(screen.getByText('Third question?')).toBeInTheDocument()
  })

  it('redirects to the results if the quiz was already submitted', async () => {
    getQuiz.mockResolvedValue(makeQuiz({ status: 'completed' }))
    renderQuiz()
    expect(await screen.findByText('Results page')).toBeInTheDocument()
  })

  it('says so when the quiz cannot be loaded', async () => {
    getQuiz.mockRejectedValue(new Error('network'))
    renderQuiz()
    expect(await screen.findByText('Could not load this quiz.')).toBeInTheDocument()
  })

  it('keeps the exam and every answer on screen when submitting fails, and lets the student try again', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    submitQuiz.mockRejectedValueOnce(new Error('network down'))
    renderQuiz()
    await screen.findByText('First question?')
    await user.click(screen.getByLabelText(/B1/))
    await user.click(screen.getByRole('button', { name: '3' }))

    await user.click(screen.getByRole('button', { name: 'Submit Exam' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not submit the quiz')
    expect(screen.getByText('Third question?')).toBeInTheDocument() // the exam is still there
    await user.click(screen.getByRole('button', { name: '1' }))
    expect(screen.getByLabelText(/B1/)).toBeChecked() // and so is the answer already given

    await user.click(screen.getByRole('button', { name: '3' }))
    await user.click(screen.getByRole('button', { name: 'Submit Exam' }))

    expect(await screen.findByText('Results page')).toBeInTheDocument()
    expect(submitQuiz).toHaveBeenCalledTimes(2)
    expect(submitQuiz.mock.calls[1][1].answers[0].selected_answer).toBe('B')
  })

  it('shows the countdown and submits automatically, exactly once, when time runs out', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'] })
    getQuiz.mockResolvedValue(makeQuiz({ time_limit_minutes: 1 }))
    renderQuiz()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.getByText('1:00')).toBeInTheDocument()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000)
    })
    expect(screen.getByText('0:30')).toBeInTheDocument()
    expect(submitQuiz).not.toHaveBeenCalled()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(40_000)
    })

    expect(submitQuiz).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Results page')).toBeInTheDocument()
  })

  it('turns the timer red in the last minute', async () => {
    getQuiz.mockResolvedValue(makeQuiz({ time_limit_minutes: 1 }))
    renderQuiz()

    expect(await screen.findByText('1:00')).toHaveClass('text-red-600')
  })
})
