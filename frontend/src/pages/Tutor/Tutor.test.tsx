import { render, screen, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as courseApi from '../../services/courseApi'
import * as tutorApi from '../../services/tutorApi'
import type { Difficulty } from '../../types/Question'
import type { TutorAnswerResponse, TutorSessionPublic, TutorTurnPublic } from '../../types/Tutor'
import { Tutor } from './Tutor'
import { deferred } from '../../test/deferred'

vi.mock('../../services/courseApi', () => ({ getCourses: vi.fn(), getWeeks: vi.fn() }))
vi.mock('../../services/tutorApi', () => ({
  createTutorSession: vi.fn(),
  getTutorHint: vi.fn(),
  submitTutorAnswer: vi.fn(),
}))

const getCourses = vi.mocked(courseApi.getCourses)
const getWeeks = vi.mocked(courseApi.getWeeks)
const createTutorSession = vi.mocked(tutorApi.createTutorSession)
const getTutorHint = vi.mocked(tutorApi.getTutorHint)
const submitTutorAnswer = vi.mocked(tutorApi.submitTutorAnswer)

const turn = (order: number, overrides: Partial<TutorTurnPublic> = {}): TutorTurnPublic => ({
  id: order + 1,
  turn_order: order,
  explanation: `Passage number ${order + 1} about heaps.`,
  question_text: `Question ${order + 1} uses a _____ here.`,
  option_a: `alpha${order}`,
  option_b: `beta${order}`,
  option_c: `gamma${order}`,
  option_d: `delta${order}`,
  difficulty_at_time: 'medium',
  document_filename: 'notes.pdf',
  page_number: order + 1,
  student_answer: null,
  is_correct: null,
  hint_used: false,
  source_passage: null,
  ...overrides,
})

const session = (turns: TutorTurnPublic[], overrides: Partial<TutorSessionPublic> = {}): TutorSessionPublic => ({
  id: 5,
  course_id: 1,
  topic: null,
  difficulty: 'medium',
  correct_streak: 0,
  incorrect_streak: 0,
  questions_asked: 0,
  questions_correct: 0,
  status: 'active',
  created_at: '2026-12-01T00:00:00Z',
  turns,
  ...overrides,
})

const answerResponse = (sessionAfter: TutorSessionPublic, overrides: Partial<TutorAnswerResponse> = {}): TutorAnswerResponse => ({
  is_correct: true,
  correct_answer: 'A',
  previous_difficulty: 'medium',
  new_difficulty: 'medium',
  difficulty_changed: false,
  session: sessionAfter,
  ...overrides,
})

beforeEach(() => {
  getCourses.mockReset().mockResolvedValue([{ id: 1, name: 'Intro to CS', description: null }])
  getWeeks.mockReset().mockResolvedValue([
    { id: 10, week_number: 1, title: 'Fundamentals', question_count: 5, difficulties: ['easy'] },
    { id: 11, week_number: 2, title: 'Data structures', question_count: 5, difficulties: ['easy'] },
  ])
  createTutorSession.mockReset()
  getTutorHint.mockReset()
  submitTutorAnswer.mockReset()
})

afterEach(() => vi.restoreAllMocks())

async function startSession(user: ReturnType<typeof userEvent.setup>) {
  render(<Tutor />)
  const start = await screen.findByRole('button', { name: 'Start tutoring session' })
  await vi.waitFor(() => expect(start).toBeEnabled())
  await user.click(start)
}

describe('Tutor page: starting', () => {
  it('lists the weeks and starts a session over all of them when none are picked', async () => {
    const user = userEvent.setup()
    createTutorSession.mockResolvedValue(session([turn(0)]))

    await startSession(user)

    expect(createTutorSession).toHaveBeenCalledWith({ course_id: 1, week_ids: null })
    expect(await screen.findByText(/Passage number 1/)).toBeInTheDocument()
    expect(screen.getByText(/Question 1 uses a _____ here/)).toBeInTheDocument()
    expect(screen.getByText(/notes\.pdf, page 1/)).toBeInTheDocument()
  })

  it('sends only the weeks the student ticked', async () => {
    const user = userEvent.setup()
    createTutorSession.mockResolvedValue(session([turn(0)]))
    render(<Tutor />)
    await user.click(await screen.findByLabelText(/Week 2: Data structures/))

    const start = screen.getByRole('button', { name: 'Start tutoring session' })
    await vi.waitFor(() => expect(start).toBeEnabled())
    await user.click(start)

    expect(createTutorSession).toHaveBeenCalledWith({ course_id: 1, week_ids: [11] })
  })

  it('keeps the page and shows an inline message when the backend is down (web 0.1.4)', async () => {
    getCourses.mockRejectedValue(new Error('offline'))
    render(<Tutor />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load courses. Is the backend running?')
    expect(screen.getByRole('heading', { name: 'Tutor' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start tutoring session' })).toBeDisabled()
  })

  it('shows an inline message and stays on the start screen when no session can be started', async () => {
    const user = userEvent.setup()
    createTutorSession.mockRejectedValue(new Error('404'))

    await startSession(user)

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not start a tutoring session')
    expect(screen.getByRole('button', { name: 'Start tutoring session' })).toBeEnabled()
  })
})

describe('Tutor page: answering', () => {
  it('disables submit until an option is chosen', async () => {
    const user = userEvent.setup()
    createTutorSession.mockResolvedValue(session([turn(0)]))
    await startSession(user)

    const submit = await screen.findByRole('button', { name: 'Submit answer' })
    expect(submit).toBeDisabled()

    await user.click(screen.getByRole('button', { name: /beta0/ }))
    expect(submit).toBeEnabled()
  })

  it('confirms a correct answer and moves on to the next question with Continue', async () => {
    const user = userEvent.setup()
    const first = turn(0)
    createTutorSession.mockResolvedValue(session([first]))
    submitTutorAnswer.mockResolvedValue(
      answerResponse(session([{ ...first, student_answer: 'A', is_correct: true }, turn(1)], { questions_asked: 1, questions_correct: 1 })),
    )
    await startSession(user)

    await user.click(await screen.findByRole('button', { name: /alpha0/ }))
    await user.click(screen.getByRole('button', { name: 'Submit answer' }))

    expect(submitTutorAnswer).toHaveBeenCalledWith(5, { selected_answer: 'A' })
    expect(await screen.findByText('Correct!')).toBeInTheDocument()
    expect(screen.getByText(/Passage number 1/)).toBeInTheDocument() // still on the answered question
    expect(screen.getByRole('button', { name: /alpha0/ })).toHaveClass('motion-right')
    expect(screen.getByRole('button', { name: /beta0/ })).not.toHaveClass('motion-right', 'motion-wrong')

    await user.click(screen.getByRole('button', { name: 'Continue' }))

    expect(screen.getByText(/Passage number 2/)).toBeInTheDocument()
    expect(screen.queryByText('Correct!')).not.toBeInTheDocument()
    expect(screen.getByText(/Question 2 uses a _____ here/)).toBeInTheDocument()
  })

  it('names the right answer when the student is wrong', async () => {
    const user = userEvent.setup()
    const first = turn(0)
    createTutorSession.mockResolvedValue(session([first]))
    submitTutorAnswer.mockResolvedValue(
      answerResponse(session([{ ...first, student_answer: 'B', is_correct: false }, turn(1)], { questions_asked: 1 }), {
        is_correct: false,
        correct_answer: 'C',
      }),
    )
    await startSession(user)

    await user.click(await screen.findByRole('button', { name: /beta0/ }))
    await user.click(screen.getByRole('button', { name: 'Submit answer' }))

    expect(await screen.findByText('Not quite — the correct answer was C.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /beta0/ })).toHaveClass('motion-wrong')
    expect(screen.getByRole('button', { name: /gamma0/ })).toHaveClass('motion-right')
    expect(screen.getByRole('button', { name: /alpha0/ })).not.toHaveClass('motion-right', 'motion-wrong')
  })

  it('says which option is chosen, and which was right, without relying on colour', async () => {
    const user = userEvent.setup()
    const first = turn(0)
    createTutorSession.mockResolvedValue(session([first]))
    submitTutorAnswer.mockResolvedValue(
      answerResponse(session([{ ...first, student_answer: 'B', is_correct: false }, turn(1)], { questions_asked: 1 }), {
        is_correct: false,
        correct_answer: 'C',
      }),
    )
    await startSession(user)

    const chosen = await screen.findByRole('button', { name: /beta0/ })
    expect(chosen).toHaveAttribute('aria-pressed', 'false')
    await user.click(chosen)
    expect(chosen).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /alpha0/ })).toHaveAttribute('aria-pressed', 'false')

    await user.click(screen.getByRole('button', { name: 'Submit answer' }))

    expect(await screen.findByRole('button', { name: /gamma0.*Correct answer/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /beta0.*Your answer/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /alpha0/ })).not.toHaveAccessibleName(/answer/)
    // The verdict appears inside a region that was there before it, so it is announced.
    expect(screen.getByText('Not quite — the correct answer was C.').closest('[aria-live="polite"]')).not.toBeNull()
  })

  it.each([
    ['medium', 'hard', 'increased to Hard'],
    ['medium', 'easy', 'decreased to Easy'],
  ] as [Difficulty, Difficulty, string][])('says when difficulty goes from %s to %s', async (before, after, text) => {
    const user = userEvent.setup()
    const first = turn(0)
    createTutorSession.mockResolvedValue(session([first]))
    submitTutorAnswer.mockResolvedValue(
      answerResponse(session([{ ...first, student_answer: 'A', is_correct: true }, turn(1)], { difficulty: after }), {
        previous_difficulty: before,
        new_difficulty: after,
        difficulty_changed: true,
      }),
    )
    await startSession(user)

    await user.click(await screen.findByRole('button', { name: /alpha0/ }))
    await user.click(screen.getByRole('button', { name: 'Submit answer' }))

    expect(await screen.findByText(new RegExp(text))).toBeInTheDocument()
  })

  it('shows the current difficulty and score while working', async () => {
    const user = userEvent.setup()
    createTutorSession.mockResolvedValue(session([turn(0)], { difficulty: 'hard', questions_asked: 4, questions_correct: 3 }))
    await startSession(user)

    expect(await screen.findByText('Difficulty: Hard')).toBeInTheDocument()
    expect(screen.getByText(/Question 5/)).toBeInTheDocument()
    expect(screen.getByText(/3\/\s*4 correct|3\/4 correct/)).toBeInTheDocument()
  })

  it('keeps the question and the session when submitting fails, and clears the message on retry (web 0.1.4)', async () => {
    const user = userEvent.setup()
    const first = turn(0)
    createTutorSession.mockResolvedValue(session([first]))
    submitTutorAnswer.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(
      answerResponse(session([{ ...first, student_answer: 'A', is_correct: true }, turn(1)], { questions_asked: 1 })),
    )
    await startSession(user)
    await user.click(await screen.findByRole('button', { name: /alpha0/ }))

    await user.click(screen.getByRole('button', { name: 'Submit answer' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not submit your answer')
    expect(screen.getByText(/Question 1 uses a _____ here/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Submit answer' }))

    expect(await screen.findByText('Correct!')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('Tutor page: hints and the end of a session', () => {
  it('shows the masked hint once and stops offering another', async () => {
    const user = userEvent.setup()
    createTutorSession.mockResolvedValue(session([turn(0)]))
    getTutorHint.mockResolvedValue({ hint: 'a___a' })
    await startSession(user)

    await user.click(await screen.findByRole('button', { name: 'Get a hint' }))

    expect(await screen.findByText('a___a')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hint shown' })).toBeDisabled()
  })

  it('keeps the session when a hint fails (web 0.1.4)', async () => {
    const user = userEvent.setup()
    createTutorSession.mockResolvedValue(session([turn(0)]))
    getTutorHint.mockRejectedValue(new Error('network'))
    await startSession(user)

    await user.click(await screen.findByRole('button', { name: 'Get a hint' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not get a hint')
    expect(screen.getByText(/Question 1 uses a _____ here/)).toBeInTheDocument()
  })

  it('shows the final score when the material runs out, and can start over', async () => {
    const user = userEvent.setup()
    const only = turn(0)
    createTutorSession.mockResolvedValue(session([only]))
    submitTutorAnswer.mockResolvedValue(
      answerResponse(session([{ ...only, student_answer: 'A', is_correct: true }], { status: 'ended', questions_asked: 1, questions_correct: 1 })),
    )
    await startSession(user)
    await user.click(await screen.findByRole('button', { name: /alpha0/ }))
    await user.click(screen.getByRole('button', { name: 'Submit answer' }))
    await user.click(await screen.findByRole('button', { name: 'Continue' }))

    expect(screen.getByRole('heading', { name: 'Session complete' })).toBeInTheDocument()
    expect(screen.getByText(/1 of 1 correct/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Start another session' }))

    expect(screen.getByRole('button', { name: 'Start tutoring session' })).toBeInTheDocument()
  })
})

describe('Tutor page: turns written by a language model', () => {
  const written = (order: number) =>
    turn(order, { explanation: `In plain words, part ${order + 1}.`, source_passage: `The original text ${order + 1}.` })

  it('says who explained it and keeps the original passage one click away', async () => {
    const user = userEvent.setup()
    createTutorSession.mockResolvedValue(session([written(0)]))

    await startSession(user)

    expect(await screen.findByText(/Explained by a language model · notes\.pdf, page 1/)).toBeInTheDocument()
    expect(screen.getByText('In plain words, part 1.')).toBeInTheDocument()
    const original = screen.getByText('The original text 1.')
    expect(original).not.toBeVisible()
    await user.click(screen.getByText('Show the original passage'))
    expect(original).toBeVisible()
  })

  it('has neither on a turn made on this server', async () => {
    const user = userEvent.setup()
    createTutorSession.mockResolvedValue(session([turn(0)]))

    await startSession(user)

    expect(await screen.findByText(/^Explanation · notes\.pdf/)).toBeInTheDocument()
    expect(screen.queryByText('Show the original passage')).not.toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('starts the next passage closed again', async () => {
    const user = userEvent.setup()
    createTutorSession.mockResolvedValue(session([written(0)]))
    submitTutorAnswer.mockResolvedValue(answerResponse(session([written(0), written(1)], { questions_asked: 1 })))
    await startSession(user)
    await user.click(await screen.findByText('Show the original passage'))

    await user.click(screen.getByRole('button', { name: /alpha0/ }))
    await user.click(screen.getByRole('button', { name: 'Submit answer' }))
    await user.click(await screen.findByRole('button', { name: 'Continue' }))

    expect(screen.getByText('The original text 2.')).not.toBeVisible()
  })

  it('says why the first turn was made here', async () => {
    const user = userEvent.setup()
    createTutorSession.mockResolvedValue(session([turn(0)], { notice: 'The AI service is busy right now.' }))

    await startSession(user)

    expect(await screen.findByRole('status')).toHaveTextContent('The AI service is busy right now.')
  })

  it('keeps the reason about the next turn until that turn is on screen', async () => {
    const user = userEvent.setup()
    createTutorSession.mockResolvedValue(session([turn(0)]))
    submitTutorAnswer.mockResolvedValue(
      answerResponse(session([turn(0), turn(1)], { questions_asked: 1, notice: 'Made on this server instead.' })),
    )
    await startSession(user)

    await user.click(await screen.findByRole('button', { name: /alpha0/ }))
    await user.click(screen.getByRole('button', { name: 'Submit answer' }))
    await screen.findByRole('button', { name: 'Continue' })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByRole('status')).toHaveTextContent('Made on this server instead.')
  })
})

describe('Tutor page: a hint that arrives late', () => {
  it('is not shown under the next question, which can still ask for its own', async () => {
    const user = userEvent.setup({ delay: null })
    const first = turn(0)
    createTutorSession.mockResolvedValue(session([first]))
    submitTutorAnswer.mockResolvedValue(
      answerResponse(session([{ ...first, student_answer: 'A', is_correct: true }, turn(1)], { questions_asked: 1 })),
    )
    const slow = deferred<{ hint: string }>()
    getTutorHint.mockReturnValue(slow.promise)
    await startSession(user)

    await user.click(await screen.findByRole('button', { name: 'Get a hint' }))
    await user.click(screen.getByRole('button', { name: /alpha0/ }))
    await user.click(screen.getByRole('button', { name: 'Submit answer' }))
    await user.click(await screen.findByRole('button', { name: 'Continue' }))
    expect(screen.getByRole('button', { name: 'Get a hint' })).toBeEnabled()

    await act(async () => slow.resolve({ hint: 'hint for the first question' }))

    expect(screen.queryByText(/hint for the first question/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Get a hint' })).toBeEnabled()
  })
})

describe('Tutor page: a hint that fails late', () => {
  it('does not put its error on the next question', async () => {
    const user = userEvent.setup({ delay: null })
    const first = turn(0)
    createTutorSession.mockResolvedValue(session([first]))
    submitTutorAnswer.mockResolvedValue(
      answerResponse(session([{ ...first, student_answer: 'A', is_correct: true }, turn(1)], { questions_asked: 1 })),
    )
    let fail!: (reason: Error) => void
    getTutorHint.mockReturnValue(new Promise((_, reject) => (fail = reject)))
    await startSession(user)

    await user.click(await screen.findByRole('button', { name: 'Get a hint' }))
    await user.click(screen.getByRole('button', { name: /alpha0/ }))
    await user.click(screen.getByRole('button', { name: 'Submit answer' }))
    await user.click(await screen.findByRole('button', { name: 'Continue' }))
    await act(async () => fail(new Error('offline')))

    expect(screen.queryByText('Could not get a hint for this question.')).not.toBeInTheDocument()
  })
})
