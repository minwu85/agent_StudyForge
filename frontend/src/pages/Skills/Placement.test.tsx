import { render, screen, within, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, type AxiosResponse } from 'axios'
import { MemoryRouter, Route, Routes, Link } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as skillApi from '../../services/skillApi'
import { running } from '../../test/skillData'
import type { PlacementState } from '../../types/Skill'
import { Placement } from './Placement'
import { deferred } from '../../test/deferred'

vi.mock('../../services/skillApi', () => ({
  startPlacement: vi.fn(),
  answerPlacement: vi.fn(),
  skipPlacement: vi.fn(),
}))
const startPlacement = vi.mocked(skillApi.startPlacement)
const answerPlacement = vi.mocked(skillApi.answerPlacement)
const skipPlacement = vi.mocked(skillApi.skipPlacement)

const refusal = (status: number, detail: string) =>
  new AxiosError('x', 'E', undefined, undefined, { status, data: { detail } } as AxiosResponse)

const finished = (): PlacementState => ({
  id: 7,
  status: 'completed',
  answered: 8,
  total: 8,
  question: null,
  result: {
    level: 3,
    level_name: 'Competent',
    estimate: 1160,
    answered: 8,
    correct: 5,
    topics: [
      { topic: 'Databases', answered: 5, correct: 4 },
      { topic: 'Networks', answered: 3, correct: 1 },
    ],
  },
})

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/skills/placement']}>
      <Routes>
        <Route path="/skills/placement" element={<Placement />} />
        <Route path="/" element={<p>Home page</p>} />
        <Route path="/skills" element={<p>Levels page</p>} />
      </Routes>
    </MemoryRouter>,
  )

const begin = async (user: ReturnType<typeof userEvent.setup>) => {
  renderPage()
  await user.click(screen.getByRole('button', { name: 'Start the placement quiz' }))
}

beforeEach(() => {
  startPlacement.mockReset().mockResolvedValue(running(0))
  answerPlacement.mockReset().mockResolvedValue(running(1))
  skipPlacement.mockReset().mockResolvedValue({ status: 'skipped', run_id: null })
})

describe('Placement: before it starts', () => {
  it('explains the quiz and offers to start or skip, without asking the server anything yet', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Placement quiz' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'About the placement quiz' })).toHaveTextContent('About 8 questions')
    expect(screen.getByRole('region', { name: 'About the placement quiz' })).toHaveTextContent('up to Advanced')
    expect(startPlacement).not.toHaveBeenCalled()
  })

  it('starting waits for the server: neither button works twice', async () => {
    startPlacement.mockReturnValue(new Promise(() => undefined))
    const user = userEvent.setup({ delay: null })
    renderPage()
    await user.click(screen.getByRole('button', { name: 'Start the placement quiz' }))
    expect(screen.getByRole('button', { name: 'Start the placement quiz' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Skip it' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Start the placement quiz' }))
    expect(startPlacement).toHaveBeenCalledTimes(1)
  })

  it('skipping is saved and leads home', async () => {
    const user = userEvent.setup({ delay: null })
    renderPage()
    await user.click(screen.getByRole('button', { name: 'Skip it' }))
    expect(skipPlacement).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('Home page')).toBeInTheDocument()
  })

  it('stays on the page, with the reason, when skipping could not be saved', async () => {
    skipPlacement.mockRejectedValue(refusal(500, 'Not now.'))
    const user = userEvent.setup({ delay: null })
    renderPage()
    await user.click(screen.getByRole('button', { name: 'Skip it' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Not now.')
    expect(screen.queryByText('Home page')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Skip it' })).toBeEnabled()
  })

  it('says so, with a way out, when there are no questions to build it from', async () => {
    startPlacement.mockRejectedValue(refusal(404, 'There are no questions to build a placement quiz from.'))
    const user = userEvent.setup({ delay: null })
    await begin(user)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('There are no questions to build a placement quiz from.')
    expect(within(alert).getByRole('link', { name: 'Add a document' })).toHaveAttribute('href', '/documents')
  })

  it('shows a plain message when starting fails without a reason', async () => {
    startPlacement.mockRejectedValue(new Error('offline'))
    const user = userEvent.setup({ delay: null })
    await begin(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not start the placement quiz. Try again.')
    expect(within(screen.getByRole('alert')).queryByRole('link')).not.toBeInTheDocument()
  })
})

describe('Placement: answering', () => {
  it('shows the first question with its four options and its place in the quiz', async () => {
    const user = userEvent.setup({ delay: null })
    await begin(user)
    expect(await screen.findByText('Question 1 of 8')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Question 100' })).toBeInTheDocument()
    expect(screen.getAllByRole('radio')).toHaveLength(4)
    expect(screen.getByText('Alpha 100', { exact: false })).toBeInTheDocument()
    expect(screen.getByText('Delta 100', { exact: false })).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Placement quiz progress' })).toHaveAttribute('aria-valuenow', '0')
  })

  it('does not show the answer, the difficulty or the topic', async () => {
    const user = userEvent.setup({ delay: null })
    await begin(user)
    await screen.findByText('Question 1 of 8')
    expect(screen.queryByText(/medium/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/correct/i)).not.toBeInTheDocument()
  })

  it('fills the progress bar by the share of questions answered', async () => {
    startPlacement.mockResolvedValue(running(2, 8))
    const user = userEvent.setup({ delay: null })
    await begin(user)
    await screen.findByText('Question 3 of 8')
    const fill = screen.getByRole('progressbar', { name: 'Placement quiz progress' }).firstElementChild as HTMLElement
    expect(fill.style.width).toBe('25%')
  })

  it('measures the bar against the quiz length the server gave', async () => {
    startPlacement.mockResolvedValue(running(1, 4))
    const user = userEvent.setup({ delay: null })
    await begin(user)
    await screen.findByText('Question 2 of 4')
    const fill = screen.getByRole('progressbar', { name: 'Placement quiz progress' }).firstElementChild as HTMLElement
    expect(fill.style.width).toBe('25%')
  })

  it('sends an answer once, even if the button is pressed again while it is on its way', async () => {
    answerPlacement.mockReturnValue(new Promise(() => undefined))
    const user = userEvent.setup({ delay: null })
    await begin(user)
    await screen.findByText('Question 1 of 8')
    await user.click(screen.getByRole('radio', { name: /Alpha 100/ }))
    await user.click(screen.getByRole('button', { name: 'Next question' }))
    expect(screen.getByRole('button', { name: 'Next question' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Next question' }))
    expect(answerPlacement).toHaveBeenCalledTimes(1)
  })

  it('cannot go on until an option is chosen', async () => {
    const user = userEvent.setup({ delay: null })
    await begin(user)
    await screen.findByText('Question 1 of 8')
    expect(screen.getByRole('button', { name: 'Next question' })).toBeDisabled()
    await user.click(screen.getByRole('radio', { name: /Charlie 100/ }))
    expect(screen.getByRole('button', { name: 'Next question' })).toBeEnabled()
  })

  it('sends the chosen option for the question on screen, then shows the next one with nothing chosen', async () => {
    const user = userEvent.setup({ delay: null })
    await begin(user)
    await screen.findByText('Question 1 of 8')
    await user.click(screen.getByRole('radio', { name: /Charlie 100/ }))
    await user.click(screen.getByRole('button', { name: 'Next question' }))
    expect(answerPlacement).toHaveBeenCalledWith(7, { question_id: 100, selected_answer: 'C' })
    expect(await screen.findByText('Question 2 of 8')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Question 101' })).toBeInTheDocument()
    for (const radio of screen.getAllByRole('radio')) expect(radio).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Next question' })).toBeDisabled()
    expect(screen.getByRole('progressbar', { name: 'Placement quiz progress' })).toHaveAttribute('aria-valuenow', '1')
  })

  it('carries on where the person stopped when the server resumes a quiz', async () => {
    startPlacement.mockResolvedValue(running(5))
    const user = userEvent.setup({ delay: null })
    await begin(user)
    expect(await screen.findByText('Question 6 of 8')).toBeInTheDocument()
  })

  it('calls the last question "Finish"', async () => {
    startPlacement.mockResolvedValue(running(7))
    const user = userEvent.setup({ delay: null })
    await begin(user)
    expect(await screen.findByRole('button', { name: 'Finish' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Next question' })).not.toBeInTheDocument()
  })

  it('uses the number of questions the server says, not a fixed 8', async () => {
    startPlacement.mockResolvedValue(running(0, 3))
    const user = userEvent.setup({ delay: null })
    await begin(user)
    expect(await screen.findByText('Question 1 of 3')).toBeInTheDocument()
  })

  it('keeps the question and the choice, and says why, when the answer could not be sent', async () => {
    answerPlacement.mockRejectedValue(refusal(500, 'Server hiccup.'))
    const user = userEvent.setup({ delay: null })
    await begin(user)
    await screen.findByText('Question 1 of 8')
    await user.click(screen.getByRole('radio', { name: /Bravo 100/ }))
    await user.click(screen.getByRole('button', { name: 'Next question' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Server hiccup.')
    expect(screen.getByText('Question 1 of 8')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Bravo 100/ })).toBeChecked()
    expect(screen.getByRole('button', { name: 'Next question' })).toBeEnabled()
  })

  it('shows the question the server expects when it says this one is not current (answered in another tab)', async () => {
    answerPlacement.mockRejectedValue(refusal(409, 'That is not the current question.'))
    const user = userEvent.setup({ delay: null })
    await begin(user)
    await screen.findByText('Question 1 of 8')
    startPlacement.mockResolvedValue(running(2))
    await user.click(screen.getByRole('radio', { name: /Alpha 100/ }))
    await user.click(screen.getByRole('button', { name: 'Next question' }))
    expect(await screen.findByText('Question 3 of 8')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(
      'That question had already been answered, so here is the next one.',
    )
    for (const radio of screen.getAllByRole('radio')) expect(radio).not.toBeChecked()
  })

  it("shows the server's own words when it refuses and cannot be re-synced", async () => {
    answerPlacement.mockRejectedValue(refusal(409, 'This placement quiz is already finished.'))
    const user = userEvent.setup({ delay: null })
    await begin(user)
    await screen.findByText('Question 1 of 8')
    startPlacement.mockRejectedValue(new Error('offline'))
    await user.click(screen.getByRole('radio', { name: /Alpha 100/ }))
    await user.click(screen.getByRole('button', { name: 'Next question' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This placement quiz is already finished.')
  })

  it('can be left, and the quiz resumes later (a link to the levels page, not a skip)', async () => {
    const user = userEvent.setup({ delay: null })
    await begin(user)
    await screen.findByText('Question 1 of 8')
    await user.click(screen.getByRole('link', { name: 'Stop for now' }))
    expect(await screen.findByText('Levels page')).toBeInTheDocument()
    expect(skipPlacement).not.toHaveBeenCalled()
  })
})

describe('Placement: the result', () => {
  const finish = async () => {
    answerPlacement.mockResolvedValue(finished())
    startPlacement.mockResolvedValue(running(7))
    const user = userEvent.setup({ delay: null })
    await begin(user)
    await screen.findByText('Question 8 of 8')
    await user.click(screen.getByRole('radio', { name: /Alpha 107/ }))
    await user.click(screen.getByRole('button', { name: 'Finish' }))
    return screen.findByRole('region', { name: 'Placement result' })
  }

  it('shows the level reached and how many were right', async () => {
    const result = await finish()
    expect(result).toHaveTextContent('Competent')
    expect(result).toHaveTextContent('level 3 of 5')
    expect(result).toHaveTextContent('You got 5 of 8 right.')
  })

  it('lists the answers by topic', async () => {
    const result = await finish()
    const rows = within(result).getAllByRole('row').slice(1)
    expect(rows.map((row) => row.textContent)).toEqual(['Databases4 of 5', 'Networks1 of 3'])
  })

  it('leaves no question on screen, and links to the levels page and to a quiz', async () => {
    const result = await finish()
    expect(screen.queryByRole('region', { name: 'Placement question' })).not.toBeInTheDocument()
    expect(within(result).getByRole('link', { name: 'See my levels' })).toHaveAttribute('href', '/skills')
    expect(within(result).getByRole('link', { name: 'Start a quiz' })).toHaveAttribute('href', '/quiz/setup')
  })
})

describe('Placement: leaving while it waits', () => {
  it('does not send you home if you have already gone somewhere else', async () => {
    const user = userEvent.setup({ delay: null })
    const slow = deferred<{ status: 'skipped'; run_id: null }>()
    skipPlacement.mockReturnValue(slow.promise)
    render(
      <MemoryRouter initialEntries={['/skills/placement']}>
        <Link to="/elsewhere">leave</Link>
        <Routes>
          <Route path="/skills/placement" element={<Placement />} />
          <Route path="/" element={<p>Home page</p>} />
          <Route path="/elsewhere" element={<p>Elsewhere</p>} />
        </Routes>
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('button', { name: 'Skip it' }))
    await user.click(screen.getByRole('link', { name: 'leave' }))
    await act(async () => slow.resolve({ status: 'skipped', run_id: null }))

    expect(screen.getByText('Elsewhere')).toBeInTheDocument()
  })
})
