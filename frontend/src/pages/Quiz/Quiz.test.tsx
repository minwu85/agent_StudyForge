import { act, render, screen, fireEvent, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, Link } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as quizApi from '../../services/quizApi'
import type { QuizPublic } from '../../types/Quiz'
import { Quiz } from './Quiz'
import { deferred } from '../../test/deferred'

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
    title: null,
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
  localStorage.clear() // the tests share quiz 7, and an exam keeps its answers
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
  it('has a level-1 heading for screen readers that names the quiz topic', async () => {
    renderQuiz()
    expect(await screen.findByRole('heading', { level: 1, name: 'Quiz: Databases' })).toBeInTheDocument()
  })

  it('has a plain "Quiz" heading when the quiz covers no single topic', async () => {
    getQuiz.mockResolvedValue(makeQuiz({ topic: null }))
    renderQuiz()
    expect(await screen.findByRole('heading', { level: 1, name: 'Quiz' })).toBeInTheDocument()
  })

  it('shows the first question with its four options', async () => {
    renderQuiz()

    expect(await screen.findByText('First question?')).toBeInTheDocument()
    expect(screen.getByText(/Question 1 of 3/)).toBeInTheDocument()
    for (const option of ['A1', 'B1', 'C1', 'D1']) expect(screen.getByText(option)).toBeInTheDocument()
  })

  it('submits every question, with null for the ones left unanswered, then goes to the results', async () => {
    const user = userEvent.setup()
    renderQuiz()
    await screen.findByText('First question?')

    await user.click(screen.getByLabelText(/B1/))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByLabelText(/D3/))
    await user.click(screen.getByRole('button', { name: 'Submit Exam' }))
    await user.click(screen.getByRole('button', { name: /^Submit with \d+ unanswered$/ }))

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
    renderQuiz()
    await screen.findByText('First question?')

    await user.click(screen.getByRole('button', { name: 'Flag' }))
    expect(screen.getByRole('button', { name: 'Flagged' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Question 3,/ })) // jump to the last question
    await user.click(screen.getByRole('button', { name: 'Submit Exam' }))
    await user.click(screen.getByRole('button', { name: /^Submit with \d+ unanswered$/ }))

    await screen.findByText('Results page')
    expect(submitQuiz.mock.calls[0][1].answers[0]).toEqual({ question_id: 1, selected_answer: null, flagged: true })
  })

  it('shows a review panel before submitting with unanswered questions, and Back keeps the exam as it was', async () => {
    const user = userEvent.setup()
    renderQuiz()
    await screen.findByText('First question?')

    await user.click(screen.getByRole('button', { name: /^Question 3,/ }))
    await user.click(screen.getByRole('button', { name: 'Submit Exam' }))

    const dialog = screen.getByRole('dialog', { name: 'Review your answers' })
    expect(dialog).toHaveTextContent('0 of 3 answered')
    expect(submitQuiz).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Back to exam' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(submitQuiz).not.toHaveBeenCalled()
    expect(screen.getByText('Third question?')).toBeInTheDocument()
  })

  it('asks before handing in even when everything is answered and nothing is flagged', async () => {
    const user = userEvent.setup()
    renderQuiz()
    await screen.findByText(/Question 1 of/)

    await user.keyboard('a{ArrowRight}b{ArrowRight}c')
    await user.click(screen.getByRole('button', { name: 'Submit Exam' }))

    expect(submitQuiz).not.toHaveBeenCalled()
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Submit now' }))
    expect(await screen.findByText('Results page')).toBeInTheDocument()
    expect(submitQuiz).toHaveBeenCalledTimes(1)
  })

  it('still shows the panel when the only thing left is a flagged question', async () => {
    const user = userEvent.setup()
    renderQuiz()
    await screen.findByText('First question?')

    await user.keyboard('a{ArrowRight}bf{ArrowRight}c')
    await user.click(screen.getByRole('button', { name: 'Submit Exam' }))

    expect(screen.getByRole('dialog', { name: 'Review your answers' })).toHaveTextContent('3 of 3 answered, 1 flagged.')
    expect(submitQuiz).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Submit now' }))
    expect(await screen.findByText('Results page')).toBeInTheDocument()
  })

  it('opens the panel from the header at any point, and a jump button goes to that question', async () => {
    const user = userEvent.setup()
    renderQuiz()
    await screen.findByText('First question?')
    await user.keyboard('a')

    await user.click(screen.getByRole('button', { name: 'Review & submit' }))
    const dialog = screen.getByRole('dialog', { name: 'Review your answers' })
    expect(dialog).toHaveTextContent('1 of 3 answered')

    await user.click(screen.getByRole('button', { name: 'Go to question 3' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('Third question?')).toBeInTheDocument()
    expect(submitQuiz).not.toHaveBeenCalled()
  })

  it('closes the panel with Escape and ignores answer and navigation shortcuts while it is open', async () => {
    const user = userEvent.setup()
    renderQuiz()
    await screen.findByText('First question?')
    await user.click(screen.getByRole('button', { name: 'Review & submit' }))

    await user.keyboard('bf{ArrowRight}')
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('First question?')).toBeInTheDocument() // did not move
    expect(screen.getByLabelText(/B1/)).not.toBeChecked() // did not answer
    expect(screen.getByRole('button', { name: 'Flag' })).toBeInTheDocument() // did not flag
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
    submitQuiz.mockRejectedValueOnce(new Error('network down'))
    renderQuiz()
    await screen.findByText('First question?')
    await user.click(screen.getByLabelText(/B1/))
    await user.click(screen.getByRole('button', { name: /^Question 3,/ }))

    await user.click(screen.getByRole('button', { name: 'Submit Exam' }))
    await user.click(screen.getByRole('button', { name: /^Submit with \d+ unanswered$/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not submit the quiz')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('Third question?')).toBeInTheDocument() // the exam is still there
    await user.click(screen.getByRole('button', { name: /^Question 1,/ }))
    expect(screen.getByLabelText(/B1/)).toBeChecked() // and so is the answer already given

    await user.click(screen.getByRole('button', { name: /^Question 3,/ }))
    await user.click(screen.getByRole('button', { name: 'Submit Exam' }))
    await user.click(screen.getByRole('button', { name: /^Submit with \d+ unanswered$/ }))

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

describe('Quiz keyboard shortcuts and progress', () => {
  it('answers with A to D and moves with the arrow keys', async () => {
    const user = userEvent.setup()
    renderQuiz()
    await screen.findByText('First question?')

    await user.keyboard('c')
    expect(screen.getByLabelText(/C1/)).toBeChecked()

    await user.keyboard('{ArrowRight}')
    expect(screen.getByText('Second question?')).toBeInTheDocument()
    await user.keyboard('B')
    expect(screen.getByLabelText(/B2/)).toBeChecked()

    await user.keyboard('{ArrowLeft}')
    expect(screen.getByText('First question?')).toBeInTheDocument()
    expect(screen.getByLabelText(/C1/)).toBeChecked() // the earlier answer is still there
  })

  it('does not run off either end of the quiz', async () => {
    const user = userEvent.setup()
    renderQuiz()
    await screen.findByText('First question?')

    await user.keyboard('{ArrowLeft}')
    expect(screen.getByText(/Question 1 of 3/)).toBeInTheDocument()

    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}')
    expect(screen.getByText(/Question 3 of 3/)).toBeInTheDocument()
  })

  it('flags and unflags with F, and counts the flagged questions', async () => {
    const user = userEvent.setup()
    renderQuiz()
    await screen.findByText('First question?')

    await user.keyboard('f')
    expect(screen.getByRole('button', { name: 'Flagged' })).toBeInTheDocument()
    expect(screen.getByText(/1 flagged/)).toBeInTheDocument()

    await user.keyboard('f')
    expect(screen.getByRole('button', { name: 'Flag' })).toBeInTheDocument()
    expect(screen.queryByText(/flagged/)).not.toBeInTheDocument()
  })

  it('submits what was answered by keyboard', async () => {
    const user = userEvent.setup()
    renderQuiz()
    await screen.findByText('First question?')

    await user.keyboard('d{ArrowRight}f{ArrowRight}a')
    await user.click(screen.getByRole('button', { name: 'Submit Exam' }))
    await user.click(screen.getByRole('button', { name: /^Submit with \d+ unanswered$/ }))

    await screen.findByText('Results page')
    expect(submitQuiz).toHaveBeenCalledWith(7, {
      answers: [
        { question_id: 1, selected_answer: 'D', flagged: false },
        { question_id: 2, selected_answer: null, flagged: true },
        { question_id: 3, selected_answer: 'A', flagged: false },
      ],
    })
  })

  it('ignores shortcuts used together with Ctrl, Cmd or Alt, so browser shortcuts still work', async () => {
    const user = userEvent.setup()
    renderQuiz()
    await screen.findByText('First question?')

    await user.keyboard('{Control>}a{/Control}')
    await user.keyboard('{Meta>}f{/Meta}')
    await user.keyboard('{Alt>}{ArrowRight}{/Alt}')

    expect(screen.getByLabelText(/A1/)).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Flag' })).toBeInTheDocument()
    expect(screen.getByText(/Question 1 of 3/)).toBeInTheDocument()
  })

  it('shows progress as the number answered', async () => {
    const user = userEvent.setup()
    renderQuiz()
    await screen.findByText('First question?')

    const bar = screen.getByRole('progressbar', { name: 'Questions answered' })
    expect(bar).toHaveAttribute('aria-valuenow', '0')
    expect(bar).toHaveAttribute('aria-valuemax', '3')

    await user.keyboard('a{ArrowRight}b')
    expect(bar).toHaveAttribute('aria-valuenow', '2')
  })

  it('stops listening when the page is left', async () => {
    const user = userEvent.setup()
    const { unmount } = renderQuiz()
    await screen.findByText('First question?')
    const removed = vi.spyOn(window, 'removeEventListener')

    unmount()

    expect(removed).toHaveBeenCalledWith('keydown', expect.any(Function))
    await user.keyboard('a') // would throw if a stale handler still touched unmounted state
  })

  it('does not steal letters typed into a text box', async () => {
    const user = userEvent.setup()
    renderQuiz()
    await screen.findByText('First question?')
    const box = document.createElement('input')
    box.type = 'text'
    document.body.appendChild(box)

    try {
      await user.click(box)
      await user.keyboard('abcdf')

      expect(box).toHaveValue('abcdf')
      expect(screen.getByLabelText(/A1/)).not.toBeChecked()
      expect(screen.getByRole('button', { name: 'Flag' })).toBeInTheDocument()
    } finally {
      box.remove()
    }
  })
})

describe('Quiz page: quick and unusual use', () => {
  it('is not handed in by a double click that runs from "Next" into "Submit Exam"', async () => {
    const user = userEvent.setup()
    renderQuiz()
    await screen.findByText(/Question 1 of/)
    await user.keyboard('a{ArrowRight}b{ArrowRight}c{ArrowLeft}')

    await user.dblClick(screen.getByRole('button', { name: 'Next' }))

    expect(submitQuiz).not.toHaveBeenCalled()
  })

  it('ignores a repeated click on the panel\'s own submit button', async () => {
    const user = userEvent.setup()
    renderQuiz()
    await screen.findByText(/Question 1 of/)
    await user.click(screen.getByRole('button', { name: 'Review & submit' }))
    const submit = within(screen.getByRole('dialog')).getByRole('button', { name: /^Submit/ })

    fireEvent.click(submit, { detail: 2 })
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Back to exam' }), { detail: 2 })
    expect(submitQuiz).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    fireEvent.click(submit, { detail: 1 })
    expect(submitQuiz).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['a dialog', () => <div role="dialog" aria-modal="true" />],
    ['a menu', () => <div role="menu" />],
  ])('takes no shortcuts while %s is open over it', async (_, cover) => {
    const user = userEvent.setup()
    const over = cover()
    const exam = (
      <MemoryRouter initialEntries={['/quiz/7']}>
        <Routes>
          <Route path="/quiz/:quizId" element={<Quiz />} />
        </Routes>
      </MemoryRouter>
    )
    const { rerender } = render(<>{exam}{over}</>)
    await screen.findByText(/Question 1 of/)

    await user.keyboard('af{ArrowRight}')
    expect(screen.getByText(/Question 1 of 3/)).toHaveTextContent('0 answered')
    expect(screen.getByText(/Question 1 of 3/)).not.toHaveTextContent('flagged')

    rerender(<>{exam}</>)
    await user.keyboard('a')
    expect(screen.getByText(/Question 1 of 3/)).toHaveTextContent('1 answered')
  })

  it.each([
    ['handing in', 'completed' as const],
    ['loading', 'loading' as const],
  ])('does not send you to the results if you left while it was %s', async (_, when) => {
    const user = userEvent.setup()
    const slow = deferred<ReturnType<typeof makeQuiz>>()
    if (when === 'loading') getQuiz.mockReturnValue(slow.promise)
    else submitQuiz.mockReturnValue(slow.promise)
    render(
      <MemoryRouter initialEntries={['/quiz/7']}>
        <Link to="/elsewhere">leave</Link>
        <Routes>
          <Route path="/quiz/:quizId" element={<Quiz />} />
          <Route path="/results/:quizId" element={<p>Results page</p>} />
          <Route path="/elsewhere" element={<p>Elsewhere</p>} />
        </Routes>
      </MemoryRouter>,
    )

    if (when !== 'loading') {
      await screen.findByText(/Question 1 of/)
      await user.click(screen.getByRole('button', { name: 'Review & submit' }))
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Submit/ }))
    }
    await user.click(screen.getByRole('link', { name: 'leave' }))
    await act(async () => slow.resolve(makeQuiz({ status: 'completed' })))

    expect(screen.getByText('Elsewhere')).toBeInTheDocument()
  })
})

describe('Quiz page: leaving and coming back', () => {
  const stored = () => localStorage.getItem('studyforge.exam.7')
  const leaveAndReturn = (view: ReturnType<typeof renderQuiz>) => {
    view.unmount()
    return renderQuiz()
  }
  const fake = () => vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'] })
  const pass = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms)
    })

  it('keeps the answers, the flags and the place', async () => {
    const user = userEvent.setup()
    const view = renderQuiz()
    await screen.findByText(/Question 1 of/)
    await user.keyboard('b{ArrowRight}f')

    leaveAndReturn(view)

    expect(await screen.findByText(/Question 2 of 3/)).toHaveTextContent('1 answered')
    expect(screen.getByText(/Question 2 of 3/)).toHaveTextContent('1 flagged')
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('radio', { name: /B1/ })).toBeChecked()
  })

  it('goes on counting from when the exam was first opened, not from coming back', async () => {
    fake()
    getQuiz.mockResolvedValue(makeQuiz({ time_limit_minutes: 1 }))
    const view = renderQuiz()
    await pass(20_000)
    view.unmount()
    await pass(10_000)

    renderQuiz()
    await pass(0)

    expect(screen.getByText('0:30')).toBeInTheDocument()
  })

  it('does not hand in by itself when the time ran out while away: it says so and waits', async () => {
    fake()
    getQuiz.mockResolvedValue(makeQuiz({ time_limit_minutes: 1 }))
    const view = renderQuiz()
    await pass(0)
    fireEvent.click(screen.getByRole('radio', { name: /C1/ }))
    view.unmount()
    await pass(120_000)

    renderQuiz()
    await pass(0) // the exam loads
    await pass(5_000) // and any timer it started has had time to fire

    expect(screen.getByRole('heading', { name: 'Time ran out while you were away' })).toBeInTheDocument()
    expect(screen.getByText(/You had answered 1 of 3/)).toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    expect(submitQuiz).not.toHaveBeenCalled()

    fireEvent.keyDown(window, { key: 'd' })
    fireEvent.click(screen.getByRole('button', { name: 'Hand in' }), { detail: 2 })
    expect(submitQuiz).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Hand in' }), { detail: 1 })
    await pass(0)

    expect(submitQuiz).toHaveBeenCalledTimes(1)
    expect(submitQuiz.mock.calls[0][1].answers.map((a) => a.selected_answer)).toEqual(['C', null, null])
    expect(screen.getByText('Results page')).toBeInTheDocument()
    expect(stored()).toBeNull()
  })

  it('says so when handing in from that screen fails, and lets you try again', async () => {
    fake()
    getQuiz.mockResolvedValue(makeQuiz({ time_limit_minutes: 1 }))
    submitQuiz.mockRejectedValueOnce(new Error('offline'))
    const view = renderQuiz()
    await pass(0)
    view.unmount()
    await pass(120_000)
    renderQuiz()
    await pass(0)

    fireEvent.click(screen.getByRole('button', { name: 'Hand in' }))
    await pass(0)

    expect(screen.getByRole('alert')).toHaveTextContent('Could not submit the quiz')
    expect(screen.getByRole('button', { name: 'Hand in' })).toBeEnabled()
    expect(stored()).not.toBeNull()
  })

  it('forgets the exam once it is handed in, and keeps it when handing in fails', async () => {
    const user = userEvent.setup()
    submitQuiz.mockRejectedValueOnce(new Error('offline'))
    renderQuiz()
    await screen.findByText(/Question 1 of/)
    await user.keyboard('a')
    const handIn = async () => {
      await user.click(screen.getByRole('button', { name: 'Review & submit' }))
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Submit/ }))
    }

    await handIn()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(stored()).toContain('"A"')

    await handIn()
    expect(await screen.findByText('Results page')).toBeInTheDocument()
    expect(stored()).toBeNull()
  })

  it('forgets an exam that turns out to be handed in already', async () => {
    localStorage.setItem('studyforge.exam.7', '{}')
    getQuiz.mockResolvedValue(makeQuiz({ status: 'completed' }))

    renderQuiz()

    expect(await screen.findByText('Results page')).toBeInTheDocument()
    expect(stored()).toBeNull()
  })
})
