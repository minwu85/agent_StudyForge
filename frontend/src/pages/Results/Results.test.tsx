import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as quizApi from '../../services/quizApi'
import * as skillApi from '../../services/skillApi'
import { event, skills } from '../../test/skillData'
import type { AnswerOption } from '../../types/Question'
import type { ResultSummary, ReviewItem, ReviewResponse } from '../../types/Result'
import { Results } from './Results'

vi.mock('../../services/quizApi', () => ({ getResultSummary: vi.fn(), getReview: vi.fn() }))
const getResultSummary = vi.mocked(quizApi.getResultSummary)
const getReview = vi.mocked(quizApi.getReview)
vi.mock('../../services/skillApi', () => ({ getSkills: vi.fn(), markEventsSeen: vi.fn() }))
const getSkills = vi.mocked(skillApi.getSkills)

function reviewItem(order: number, topic: string, picked: AnswerOption | null, flagged = false): ReviewItem {
  return {
    question_order: order,
    selected_answer: picked,
    is_correct: picked === null ? false : picked === 'A',
    flagged,
    question: {
      id: order + 1, topic, question_text: `Question text ${order + 1}`,
      option_a: 'Right one', option_b: 'Wrong one', option_c: 'Other', option_d: 'Another',
      difficulty: 'easy', correct_answer: 'A', explanation: `Because ${order + 1}`, source_document_id: null,
    },
  }
}

const SUMMARY: ResultSummary = {
  quiz_id: 4, question_count: 5, correct_count: 2, score_percentage: 40,
  started_at: '2026-12-01T10:00:00Z', completed_at: '2026-12-01T10:10:00Z', time_taken_seconds: 600,
}

// Databases: 2 of 3 right. Networks: 0 of 2 (one wrong, one skipped and flagged).
const REVIEW: ReviewResponse = {
  quiz_id: 4,
  items: [
    reviewItem(0, 'Databases', 'A'),
    reviewItem(1, 'Databases', 'A', true),
    reviewItem(2, 'Databases', 'B'),
    reviewItem(3, 'Networks', 'C'),
    reviewItem(4, 'Networks', null, true),
  ],
}

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/results/4']}>
      <Routes>
        <Route path="/results/:quizId" element={<Results />} />
      </Routes>
    </MemoryRouter>,
  )

const shownQuestions = () => screen.queryAllByText(/^\d+\. Question text/).map((el) => el.textContent?.match(/Question text \d+/)?.[0])

beforeEach(() => {
  getResultSummary.mockReset()
  getReview.mockReset()
  getResultSummary.mockResolvedValue(SUMMARY)
  getReview.mockResolvedValue(REVIEW)
  getSkills.mockReset().mockResolvedValue(skills())
})

describe('Results page', () => {
  it('has a level-1 heading for screen readers, since the score ring is only a picture', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { level: 1, name: 'Quiz results' })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })

  it('shows the score, the count and the time taken', async () => {
    renderPage()
    expect(await screen.findByText('40%')).toBeInTheDocument()
    expect(screen.getByText('2 out of 5 correct')).toBeInTheDocument()
    expect(screen.getByText('Completed in 10 min')).toBeInTheDocument()
  })

  it.each([
    [85, /Strong result/],
    [55, /decent start/],
    [20, /tough/],
  ])('a score of %s gets a matching message', async (score, message) => {
    getResultSummary.mockResolvedValue({ ...SUMMARY, score_percentage: score })
    renderPage()
    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it('omits the time when it is unknown', async () => {
    getResultSummary.mockResolvedValue({ ...SUMMARY, time_taken_seconds: null })
    renderPage()
    await screen.findByText('40%')
    expect(screen.queryByText(/Completed in/)).not.toBeInTheDocument()
  })

  it('shows the review straight away, without a button to open it', async () => {
    renderPage()
    expect(await screen.findByText('1. Question text 1')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Review Answers' })).not.toBeInTheDocument()
  })

  it('breaks the result down by topic, weakest first', async () => {
    renderPage()
    const section = (await screen.findByText('By topic')).closest('section') as HTMLElement
    const rows = within(section).getAllByRole('listitem').map((li) => li.textContent)

    expect(rows[0]).toMatch(/Networks.*0 of 2.*0%/)
    expect(rows[1]).toMatch(/Databases.*2 of 3.*67%/)
  })

  it('suggests practising the weakest topic that is not already perfect', async () => {
    renderPage()
    expect(await screen.findByRole('link', { name: 'Practice Networks' })).toHaveAttribute('href', '/quiz/setup?topic=Networks')
  })

  it('does not suggest practice when every topic was perfect', async () => {
    getReview.mockResolvedValue({ quiz_id: 4, items: [reviewItem(0, 'Databases', 'A'), reviewItem(1, 'Networks', 'A')] })
    renderPage()
    await screen.findByText('By topic')
    expect(screen.queryByRole('link', { name: /^Practice/ })).not.toBeInTheDocument()
  })

  it('counts each filter correctly', async () => {
    renderPage()
    await screen.findByText('By topic')
    expect(screen.getByRole('button', { name: 'All (5)' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Wrong (2)' })).toBeInTheDocument() // one wrong pick and one in Networks
    expect(screen.getByRole('button', { name: 'Flagged (2)' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Unanswered (1)' })).toBeInTheDocument()
  })

  it('shows only wrong answers (not skipped ones) under "Wrong"', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Wrong (2)' }))
    expect(shownQuestions()).toEqual(['Question text 3', 'Question text 4'])
  })
  // Note: question 5 was skipped, so it is "unanswered", not "wrong". Question 3 and 4 were answered and wrong.

  it('shows only flagged questions under "Flagged"', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Flagged (2)' }))
    expect(shownQuestions()).toEqual(['Question text 2', 'Question text 5'])
  })

  it('shows only skipped questions under "Unanswered", with a note', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Unanswered (1)' }))
    expect(shownQuestions()).toEqual(['Question text 5'])
    expect(screen.getByText('You did not answer this question.')).toBeInTheDocument()
  })

  it('marks the active filter and returns to everything under "All"', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Wrong (2)' }))
    expect(screen.getByRole('button', { name: 'Wrong (2)' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'All (5)' })).toHaveAttribute('aria-pressed', 'false')

    await user.click(screen.getByRole('button', { name: 'All (5)' }))
    expect(shownQuestions()).toHaveLength(5)
  })

  it('congratulates instead of showing an empty list when there is nothing wrong', async () => {
    const user = userEvent.setup()
    getReview.mockResolvedValue({ quiz_id: 4, items: [reviewItem(0, 'Databases', 'A')] })
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Wrong (0)' }))
    expect(screen.getByText('No wrong answers. Nicely done.')).toBeInTheDocument()
  })

  it('marks the correct answer and the wrong pick in each review card', async () => {
    renderPage()
    const card = (await screen.findByText('3. Question text 3')).closest('div') as HTMLElement
    expect(within(card).getByText(/A\. Right one ✓ Correct answer/)).toBeInTheDocument()
    expect(within(card).getByText(/B\. Wrong one ✗ Your answer/)).toBeInTheDocument()
    expect(within(card).getByText('Because 3')).toBeInTheDocument()
  })

  it('labels flagged questions in the review', async () => {
    renderPage()
    const flagged = await screen.findByText('2. Question text 2')
    expect(within(flagged).getByText('Flagged')).toBeInTheDocument()
  })

  it('links onward to a new quiz and to the history', async () => {
    renderPage()
    expect(await screen.findByRole('link', { name: 'Take Another Quiz' })).toHaveAttribute('href', '/quiz/setup')
    expect(screen.getByRole('link', { name: 'All quizzes' })).toHaveAttribute('href', '/history')
  })

  it('still shows the score when only the review fails, with an alert', async () => {
    getReview.mockRejectedValue(new Error('offline'))
    renderPage()
    expect(await screen.findByText('40%')).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not load the answer review/)
    expect(screen.queryByText('By topic')).not.toBeInTheDocument()
  })

  it('celebrates a level-up right after the quiz', async () => {
    getSkills.mockResolvedValue(skills({ events: [event(1, 'Databases', 3)] }))
    renderPage()
    expect(await screen.findByRole('region', { name: 'Level up' })).toHaveTextContent('Databases: now Competent')
  })

  it('shows no level-up box when there is none', async () => {
    renderPage()
    await screen.findByText('40%')
    expect(screen.queryByRole('region', { name: 'Level up' })).not.toBeInTheDocument()
  })

  it('still shows the results when the levels cannot be loaded', async () => {
    getSkills.mockRejectedValue(new Error('offline'))
    renderPage()
    expect(await screen.findByText('40%')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Level up' })).not.toBeInTheDocument()
  })

  it('shows only an error when the score itself cannot be loaded', async () => {
    getResultSummary.mockRejectedValue(new Error('404'))
    renderPage()
    expect(await screen.findByText('Could not load results for this quiz.')).toBeInTheDocument()
  })
})
