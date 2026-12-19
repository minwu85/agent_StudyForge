import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as memoryApi from '../../services/memoryApi'
import * as progressApi from '../../services/progressApi'
import type { MemoryProfileResponse } from '../../types/Memory'
import type { ProgressSummary } from '../../types/Progress'
import { Progress } from './Progress'

vi.mock('../../services/progressApi', () => ({ getProgress: vi.fn() }))
vi.mock('../../services/memoryApi', () => ({ getMemoryProfile: vi.fn() }))

const getProgress = vi.mocked(progressApi.getProgress)
const getMemoryProfile = vi.mocked(memoryApi.getMemoryProfile)

const SUMMARY: ProgressSummary = {
  total_quizzes: 2,
  average_score_percentage: 62.5,
  score_trend: [
    { quiz_id: 1, completed_at: '2026-12-01T00:00:00Z', score_percentage: 50 },
    { quiz_id: 2, completed_at: '2026-12-02T00:00:00Z', score_percentage: 75 },
  ],
  topic_accuracy: [{ topic: 'Databases', accuracy_percentage: 80, attempts: 5 }],
}

const MEMORY: MemoryProfileResponse = {
  weak_topics: [{ topic: 'Data & Structures', attempts: 10, accuracy_percentage: 54, recommended_difficulty: 'easy' }],
  strong_topics: [{ topic: 'Databases', attempts: 5, accuracy_percentage: 80, recommended_difficulty: 'hard' }],
  recommendation: 'Focus on Data & Structures first. Complete 10 easy-difficulty questions.',
  recent_mistakes: [
    { question_id: 4, question_text: 'What is a heap?', topic: 'Data & Structures', quiz_id: 2, selected_answer: 'B', correct_answer: 'C', created_at: '2026-12-02T00:00:00Z' },
  ],
}

const renderPage = () =>
  render(
    <MemoryRouter>
      <Progress />
    </MemoryRouter>,
  )

beforeEach(() => {
  getProgress.mockReset().mockResolvedValue(SUMMARY)
  getMemoryProfile.mockReset().mockResolvedValue(MEMORY)
})

afterEach(() => vi.restoreAllMocks())

describe('Progress page', () => {
  it('shows the quiz count, the average and the topic accuracy', async () => {
    renderPage()

    expect(await screen.findByText('62.5%')).toBeInTheDocument()
    expect(screen.getByText('Quizzes completed').nextElementSibling).toHaveTextContent('2')
    const accuracy = screen.getByText('Accuracy by topic').closest('div') as HTMLElement
    expect(within(accuracy).getByText('Databases')).toBeInTheDocument()
    expect(within(accuracy).getByText(/80%/)).toBeInTheDocument()
  })

  it('draws the score trend as an SVG with a point per quiz', async () => {
    const { container } = renderPage()
    await screen.findByText('62.5%')

    expect(container.querySelectorAll('svg circle')).toHaveLength(2)
  })

  it('says so when there is nothing to chart yet', async () => {
    getProgress.mockResolvedValue({ total_quizzes: 0, average_score_percentage: 0, score_trend: [], topic_accuracy: [] })
    getMemoryProfile.mockResolvedValue({ weak_topics: [], strong_topics: [], recommendation: null, recent_mistakes: [] })
    renderPage()

    expect(await screen.findByText('No completed quizzes yet.')).toBeInTheDocument()
    expect(screen.getByText('No answered questions yet.')).toBeInTheDocument()
    expect(screen.queryByText('Learning memory')).not.toBeInTheDocument()
  })

  it('shows the learning memory with a practice link that carries the weakest topic and its difficulty', async () => {
    renderPage()

    expect(await screen.findByText('Learning memory')).toBeInTheDocument()
    expect(screen.getByText(/Focus on Data & Structures first/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Practice this topic' })).toHaveAttribute(
      'href',
      '/quiz/setup?topic=Data%20%26%20Structures&difficulty=easy',
    )
    expect(screen.getByText('54%')).toBeInTheDocument()
  })

  it('lists recent mistakes with what was picked and what was right', async () => {
    renderPage()

    expect(await screen.findByText('What is a heap?')).toBeInTheDocument()
    expect(screen.getByText(/picked B, correct was C/)).toBeInTheDocument()
  })

  it('still shows the page if the learning memory cannot be loaded', async () => {
    getMemoryProfile.mockRejectedValue(new Error('offline'))
    renderPage()

    expect(await screen.findByText('62.5%')).toBeInTheDocument()
    expect(screen.queryByText('Learning memory')).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says so when progress cannot be loaded', async () => {
    getProgress.mockRejectedValue(new Error('offline'))
    renderPage()

    expect(await screen.findByText('Could not load progress. Is the backend running?')).toBeInTheDocument()
  })

  // Found in 0.17.2: while loading, and after a failure, the page used to have no level-1 heading at all.
  it('keeps its level-1 heading while the data is loading', () => {
    getProgress.mockReturnValue(new Promise(() => undefined))
    renderPage()

    expect(screen.getByRole('heading', { level: 1, name: 'Progress' })).toBeInTheDocument()
    expect(screen.getByText('Loading progress…')).toBeInTheDocument()
  })

  it('keeps its level-1 heading when the data cannot be loaded', async () => {
    getProgress.mockRejectedValue(new Error('offline'))
    renderPage()

    await screen.findByText('Could not load progress. Is the backend running?')
    expect(screen.getByRole('heading', { level: 1, name: 'Progress' })).toBeInTheDocument()
  })
})
