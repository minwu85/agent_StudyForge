import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as progressApi from '../../services/progressApi'
import * as quizApi from '../../services/quizApi'
import type { ProgressSummary } from '../../types/Progress'
import type { TopicOverview } from '../../types/Topics'
import { Topics } from './Topics'

vi.mock('../../services/quizApi', () => ({ getTopicOverview: vi.fn() }))
vi.mock('../../services/progressApi', () => ({ getProgress: vi.fn() }))
const getTopicOverview = vi.mocked(quizApi.getTopicOverview)
const getProgress = vi.mocked(progressApi.getProgress)

const DATABASES: TopicOverview = {
  topic: 'Databases',
  question_count: 6,
  by_difficulty: { easy: 2, medium: 3, hard: 1 },
  weeks: [{ id: 3, week_number: 3, title: 'Databases & SQL' }],
  from_documents: 0,
  samples: ['What does ACID stand for?', 'Which SQL join returns only matching rows?'],
}
const WEB: TopicOverview = {
  topic: 'Web Development',
  question_count: 1,
  by_difficulty: { easy: 1, medium: 0, hard: 0 },
  weeks: [
    { id: 4, week_number: 4, title: 'Web Development' },
    { id: 5, week_number: 5, title: 'Servers' },
  ],
  from_documents: 1,
  samples: [],
}

const progress = (topic_accuracy: ProgressSummary['topic_accuracy']): ProgressSummary => ({
  total_quizzes: 2, average_score_percentage: 50, score_trend: [], topic_accuracy,
})

// A card exists only once the topics have loaded, so wait for it.
const card = async (name: string) => within(await screen.findByRole('article', { name }))

function renderPage() {
  return render(
    <MemoryRouter>
      <Topics />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  getTopicOverview.mockReset().mockResolvedValue([DATABASES, WEB])
  getProgress.mockReset().mockResolvedValue(progress([{ topic: 'Databases', accuracy_percentage: 75, attempts: 8 }]))
})

describe('Topics page', () => {
  it('shows each topic with its question count, difficulty mix (zeros included) and weeks', async () => {
    renderPage()
    const databases = await card('Databases')
    expect(await screen.findByRole('heading', { level: 1, name: 'Topics' })).toBeInTheDocument()

    expect(databases.getByText('6 questions')).toBeInTheDocument()
    expect(databases.getAllByRole('listitem').slice(0, 3).map((li) => li.textContent)).toEqual(['Easy 2', 'Medium 3', 'Hard 1'])
    expect(databases.getByText('Taught in Week 3: Databases & SQL')).toBeInTheDocument()

    expect((await card('Web Development')).getAllByRole('listitem').slice(0, 3).map((li) => li.textContent)).toEqual(['Easy 1', 'Medium 0', 'Hard 0'])
    expect((await card('Web Development')).getByText(/Week 4: Web Development; Week 5: Servers/)).toBeInTheDocument()
  })

  it('says when questions were made from your documents, and uses the singular for one question', async () => {
    renderPage()
    const web = await card('Web Development')
    expect(await web.findByText(/1 question, 1 made from your documents/)).toBeInTheDocument()
    expect((await card('Databases')).queryByText(/made from your documents/)).not.toBeInTheDocument()
  })

  it('lists sample questions under "What it asks", and no such section when there are none', async () => {
    const user = userEvent.setup()
    renderPage()
    const databases = await card('Databases')
    await user.click(await databases.findByText('What it asks'))

    expect(databases.getByText('What does ACID stand for?')).toBeInTheDocument()
    expect((await card('Web Development')).queryByText('What it asks')).not.toBeInTheDocument()
  })

  it('shows the student\'s accuracy for a practised topic and "Not practised yet" for the rest', async () => {
    renderPage()
    expect(await (await card('Databases')).findByText('75%')).toBeInTheDocument()
    expect((await card('Databases')).getByText('over 8 answers')).toBeInTheDocument()
    expect((await card('Web Development')).getByText('Not practised yet')).toBeInTheDocument()
  })

  it('does not claim a topic is unpractised when the accuracy could not be loaded', async () => {
    getProgress.mockRejectedValue(new Error('down'))
    renderPage()
    await (await card('Databases')).findByText('6 questions')

    expect(screen.queryByText('Not practised yet')).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('links to a quiz on the topic, and to one per difficulty that has questions', async () => {
    renderPage()
    const databases = await card('Databases')
    expect(await databases.findByRole('link', { name: 'Practice Databases' })).toHaveAttribute('href', '/quiz/setup?topic=Databases')
    expect(databases.getByRole('link', { name: 'Practice Databases, hard only' })).toHaveAttribute('href', '/quiz/setup?topic=Databases&difficulty=hard')

    const web = await card('Web Development')
    expect(web.getByRole('link', { name: 'Practice Web Development, easy only' })).toBeInTheDocument()
    expect(web.queryByRole('link', { name: /medium only/ })).not.toBeInTheDocument()
    expect(web.queryByRole('link', { name: /hard only/ })).not.toBeInTheDocument()
  })

  it('shows a loading note, then an alert if the topics cannot be loaded', async () => {
    getTopicOverview.mockRejectedValue(new Error('down'))
    renderPage()
    expect(screen.getByText('Loading topics…')).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the topics')
  })

  it('points to Documents when there are no questions at all', async () => {
    getTopicOverview.mockResolvedValue([])
    renderPage()
    expect(await screen.findByText(/There are no questions yet/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Upload a document' })).toHaveAttribute('href', '/documents')
  })
})
