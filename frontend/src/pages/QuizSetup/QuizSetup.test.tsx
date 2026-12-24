import { render, screen, within, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, Link } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as courseApi from '../../services/courseApi'
import * as quizApi from '../../services/quizApi'
import type { QuestionGenerationResponse, QuizPublic } from '../../types/Quiz'
import { QuizSetup } from './QuizSetup'
import { deferred } from '../../test/deferred'

vi.mock('../../services/courseApi', () => ({ getCourses: vi.fn(), getWeeks: vi.fn() }))
vi.mock('../../services/quizApi', () => ({ getTopics: vi.fn(), createQuiz: vi.fn(), generateQuestions: vi.fn() }))

const getCourses = vi.mocked(courseApi.getCourses)
const getWeeks = vi.mocked(courseApi.getWeeks)
const getTopics = vi.mocked(quizApi.getTopics)
const createQuiz = vi.mocked(quizApi.createQuiz)
const generateQuestions = vi.mocked(quizApi.generateQuestions)

const TOPICS = [
  { topic: 'Databases', question_count: 6, difficulties: ['easy', 'medium'] as const },
  { topic: 'Python Basics', question_count: 8, difficulties: ['easy', 'hard'] as const },
].map((t) => ({ ...t, difficulties: [...t.difficulties] }))

const WEEKS = [
  { id: 10, week_number: 1, title: 'Fundamentals', question_count: 8, difficulties: ['easy' as const] },
  { id: 11, week_number: 2, title: 'Databases', question_count: 6, difficulties: ['easy' as const] },
]

function renderSetup(url = '/quiz/setup') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/quiz/setup" element={<QuizSetup />} />
        <Route path="/quiz/:quizId" element={<p>Quiz started</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

const startButton = () => screen.getByRole('button', { name: /Start Exam|Starting/ })

beforeEach(() => {
  getCourses.mockReset().mockResolvedValue([{ id: 1, name: 'Intro to CS', description: null }])
  getWeeks.mockReset().mockResolvedValue(WEEKS)
  getTopics.mockReset().mockResolvedValue(TOPICS)
  createQuiz.mockReset().mockResolvedValue({ id: 99 } as QuizPublic)
  generateQuestions.mockReset()
})

afterEach(() => vi.restoreAllMocks())

describe('Quiz setup: the form', () => {
  it('starts an exam over everything with sensible defaults', async () => {
    const user = userEvent.setup()
    renderSetup()
    await screen.findByText('Intro to CS')
    await vi.waitFor(() => expect(startButton()).toBeEnabled())

    await user.click(startButton())

    expect(createQuiz).toHaveBeenCalledWith({
      topic: null,
      difficulty: null,
      week_ids: null,
      question_count: 10,
      time_limit_minutes: 15,
    })
    expect(await screen.findByText('Quiz started')).toBeInTheDocument()
  })

  it('sends the chosen weeks and shows how many questions they hold', async () => {
    const user = userEvent.setup()
    renderSetup()
    await user.click(await screen.findByLabelText(/Week 1: Fundamentals/))
    await user.click(screen.getByLabelText(/Week 2: Databases/))

    expect(screen.getByText(/up to 14 available/)).toBeInTheDocument()
    await user.click(startButton())

    expect(createQuiz).toHaveBeenCalledWith(expect.objectContaining({ week_ids: [10, 11] }))
  })

  it('disables Start Exam when there are no questions to build one from', async () => {
    getTopics.mockResolvedValue([])
    getWeeks.mockResolvedValue([])
    renderSetup()
    await screen.findByText('Intro to CS')

    expect(startButton()).toBeDisabled()
  })

  it('shows an inline message and stays usable when the quiz cannot be created', async () => {
    const user = userEvent.setup()
    createQuiz.mockRejectedValue(new Error('404'))
    renderSetup()
    await screen.findByText('Intro to CS')

    await user.click(startButton())

    expect(await screen.findByText('Could not create quiz. Try different filters.')).toBeInTheDocument()
    expect(startButton()).toBeEnabled()
  })
})

describe('Quiz setup: pre-filled from a link (web 0.1.3)', () => {
  it('pre-selects the topic and difficulty from the URL, and builds the quiz with them', async () => {
    const user = userEvent.setup()
    renderSetup('/quiz/setup?topic=Databases&difficulty=hard')

    expect(await screen.findByDisplayValue('Databases (6)')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Hard')).toBeInTheDocument()
    await user.click(startButton())

    expect(createQuiz).toHaveBeenCalledWith(expect.objectContaining({ topic: 'Databases', difficulty: 'hard' }))
  })

  it('never offers more questions than exist: a default of 10 on a 6-question topic becomes 6', async () => {
    const user = userEvent.setup()
    renderSetup('/quiz/setup?topic=Databases')
    await screen.findByDisplayValue('Databases (6)')

    expect(screen.getByRole('spinbutton', { name: /Number of questions/ })).toHaveValue(6)
    await user.click(startButton())

    expect(createQuiz).toHaveBeenCalledWith(expect.objectContaining({ topic: 'Databases', question_count: 6 }))
  })

  it('ignores a difficulty that is not easy, medium or hard', async () => {
    renderSetup('/quiz/setup?difficulty=impossible')
    await screen.findByText('Intro to CS')

    expect(screen.getByDisplayValue('Any difficulty')).toBeInTheDocument()
  })

  it('falls back to "Any topic" when the topic in the link does not exist, instead of quietly filtering by it', async () => {
    const user = userEvent.setup()
    renderSetup('/quiz/setup?topic=Astrology')
    await screen.findByDisplayValue('Any topic')
    await vi.waitFor(() => expect(startButton()).toBeEnabled())

    await user.click(startButton())

    expect(createQuiz).toHaveBeenCalledWith(expect.objectContaining({ topic: null }))
  })
})

describe('Quiz setup: the Quiz Agent panel', () => {
  const response = (overrides: Partial<QuestionGenerationResponse> = {}): QuestionGenerationResponse => ({
    requested: 3,
    accepted: [
      {
        id: 51, topic: 'Generated', question_text: 'A _____ stores data.', option_a: 'a', option_b: 'b', option_c: 'c',
        option_d: 'd', difficulty: 'medium', correct_answer: 'A', explanation: 'x', source_document_id: 1,
      },
      {
        id: 52, topic: 'Generated', question_text: 'Hash tables use an _____.', option_a: 'a', option_b: 'b', option_c: 'c',
        option_d: 'd', difficulty: 'medium', correct_answer: 'B', explanation: 'x', source_document_id: 1,
      },
    ],
    rejected: [{ document_filename: 'notes.pdf', page_number: 2, reason: 'Duplicate options' }],
    difficulty: 'medium',
    written_by: null,
    model_count: 0,
    notice: null,
    ...overrides,
  })

  const panel = () => screen.getByText('Quiz Agent: generate questions').closest('div.rounded-xl') as HTMLElement

  it('generates with the panel settings and the ticked weeks, then reports what happened', async () => {
    const user = userEvent.setup()
    generateQuestions.mockResolvedValue(response())
    renderSetup()
    await user.click(await screen.findByLabelText(/Week 2: Databases/))
    await user.selectOptions(within(panel()).getAllByRole('combobox')[0], 'hard')
    await user.type(within(panel()).getByPlaceholderText('Generated'), 'Heaps ')

    await user.click(within(panel()).getByRole('button', { name: 'Generate questions from my documents' }))

    expect(generateQuestions).toHaveBeenCalledWith({
      course_id: 1,
      week_ids: [11],
      topic: 'Heaps',
      difficulty: 'hard',
      question_count: 5,
    })
    expect(await within(panel()).findByText(/2 of 3 requested questions accepted, 1 rejected/)).toBeInTheDocument()
    expect(within(panel()).getByText('A _____ stores data.')).toBeInTheDocument()
    expect(within(panel()).getByText(/notes\.pdf \(p\.2\): Duplicate options/)).toBeInTheDocument()
  })

  const generate = async (result: QuestionGenerationResponse) => {
    const user = userEvent.setup()
    generateQuestions.mockResolvedValue(result)
    renderSetup()
    await screen.findByText('Intro to CS')
    await user.click(within(panel()).getByRole('button', { name: 'Generate questions from my documents' }))
    await within(panel()).findByText(/accepted/)
    return user
  }

  it('asks for the difficulty of your level unless another is chosen', async () => {
    await generate(response({ difficulty: 'hard' }))

    expect(within(panel()).getAllByRole('combobox')[0]).toHaveDisplayValue('My level')
    expect(generateQuestions).toHaveBeenCalledWith(expect.objectContaining({ difficulty: null }))
    expect(within(panel()).getByText(/Difficulty: hard\. Fill-in-the-gap questions made on this server\./)).toBeInTheDocument()
    expect(within(panel()).queryByRole('status')).not.toBeInTheDocument()
  })

  it('names the model that wrote them and shows why some were not', async () => {
    await generate(response({ written_by: 'claude-opus-5-6', model_count: 1, notice: 'The rest are fill-in-the-gap.' }))

    expect(within(panel()).getByText(/1 written by claude-opus-5-6\./)).toBeInTheDocument()
    expect(within(panel()).getByRole('status')).toHaveTextContent('The rest are fill-in-the-gap.')
    expect(within(panel()).queryByText(/Fill-in-the-gap questions made on this server\./)).not.toBeInTheDocument()
  })

  it('refreshes the topic and week counts after questions were added', async () => {
    const user = userEvent.setup()
    generateQuestions.mockResolvedValue(response())
    renderSetup()
    await screen.findByText('Intro to CS')
    expect(getTopics).toHaveBeenCalledTimes(1)

    await user.click(within(panel()).getByRole('button', { name: 'Generate questions from my documents' }))
    await within(panel()).findByText(/accepted/)

    expect(getTopics).toHaveBeenCalledTimes(2)
    expect(getWeeks).toHaveBeenCalledTimes(2)
  })

  it('says to upload documents when nothing at all came back', async () => {
    const user = userEvent.setup()
    generateQuestions.mockResolvedValue(response({ requested: 5, accepted: [], rejected: [] }))
    renderSetup()
    await screen.findByText('Intro to CS')

    await user.click(within(panel()).getByRole('button', { name: 'Generate questions from my documents' }))

    expect(await within(panel()).findByText(/No processed documents found/)).toBeInTheDocument()
  })

  it('shows an inline error and keeps the panel usable when generation fails', async () => {
    const user = userEvent.setup()
    generateQuestions.mockRejectedValue(new Error('500'))
    renderSetup()
    await screen.findByText('Intro to CS')

    await user.click(within(panel()).getByRole('button', { name: 'Generate questions from my documents' }))

    expect(await within(panel()).findByText(/Could not generate questions/)).toBeInTheDocument()
    expect(within(panel()).getByRole('button', { name: 'Generate questions from my documents' })).toBeEnabled()
  })
})

describe('Quiz setup: leaving while it waits', () => {
  it('does not pull you into a quiz that arrives after you have gone', async () => {
    const user = userEvent.setup({ delay: null })
    const slow = deferred<QuizPublic>()
    createQuiz.mockReturnValue(slow.promise)
    render(
      <MemoryRouter initialEntries={['/quiz/setup']}>
        <Link to="/elsewhere">leave</Link>
        <Routes>
          <Route path="/quiz/setup" element={<QuizSetup />} />
          <Route path="/quiz/:quizId" element={<p>Quiz started</p>} />
          <Route path="/elsewhere" element={<p>Elsewhere</p>} />
        </Routes>
      </MemoryRouter>,
    )

    await vi.waitFor(() => expect(startButton()).toBeEnabled())
    await user.click(startButton())
    await user.click(screen.getByRole('link', { name: 'leave' }))
    await act(async () => slow.resolve({ id: 99 } as QuizPublic))

    expect(screen.getByText('Elsewhere')).toBeInTheDocument()
  })
})
