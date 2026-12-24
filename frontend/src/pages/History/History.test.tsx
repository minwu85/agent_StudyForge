import { act, render, screen, waitFor, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, Link } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as csv from '../../lib/csv'
import * as dashboardApi from '../../services/dashboardApi'
import * as quizApi from '../../services/quizApi'
import type { QuizHistoryItem, QuizHistoryResponse } from '../../types/Dashboard'
import { History } from './History'
import { deferred } from '../../test/deferred'

vi.mock('../../services/dashboardApi', () => ({ getHistory: vi.fn() }))
vi.mock('../../services/quizApi', () => ({
  getTopics: vi.fn(),
  updateQuiz: vi.fn(),
  deleteQuiz: vi.fn(),
  retakeQuiz: vi.fn(),
  bulkQuizzes: vi.fn(),
}))
vi.mock('../../lib/csv', async (original) => ({
  ...(await original<typeof import('../../lib/csv')>()),
  downloadTextFile: vi.fn(),
}))

const getHistory = vi.mocked(dashboardApi.getHistory)
const getTopics = vi.mocked(quizApi.getTopics)
const updateQuiz = vi.mocked(quizApi.updateQuiz)
const deleteQuiz = vi.mocked(quizApi.deleteQuiz)
const retakeQuiz = vi.mocked(quizApi.retakeQuiz)
const bulkQuizzes = vi.mocked(quizApi.bulkQuizzes)
const downloadTextFile = vi.mocked(csv.downloadTextFile)

const item = (id: number, overrides: Partial<QuizHistoryItem> = {}): QuizHistoryItem => {
  const quiz: QuizHistoryItem = {
    id,
    title: null,
    display_title: '',
    archived: false,
    topic: 'Databases',
    difficulty: 'easy',
    week_ids: null,
    question_count: 10,
    time_limit_minutes: null,
    status: 'completed',
    correct_count: 8,
    score_percentage: 80,
    started_at: '2026-12-01T10:00:00Z',
    completed_at: '2026-12-01T10:12:00Z',
    time_taken_seconds: 720,
    ...overrides,
  }
  // What the server works out: the title, else the topic, else "Mixed quiz".
  return {
    ...quiz,
    display_title: overrides.display_title ?? quiz.title ?? quiz.topic ?? 'Mixed quiz',
  }
}

const page = (items: QuizHistoryItem[], total = items.length): QuizHistoryResponse => ({ total, items })
const renderPage = () =>
  render(
    <MemoryRouter>
      <History />
    </MemoryRouter>,
  )

beforeEach(() => {
  getHistory.mockReset()
  getTopics.mockReset()
  downloadTextFile.mockReset()
  getHistory.mockResolvedValue(page([item(2), item(1, { topic: null, score_percentage: 30, correct_count: 3 })]))
  getTopics.mockResolvedValue([
    { topic: 'Databases', question_count: 6, difficulties: ['easy'] },
    { topic: 'Python Basics', question_count: 8, difficulties: ['easy'] },
  ])
})

describe('History page', () => {
  it('lists each quiz with its score, size and time', async () => {
    renderPage()
    const first = (await screen.findAllByRole('listitem'))[0]

    expect(first).toHaveTextContent('Databases')
    expect(first).toHaveTextContent('80%')
    expect(first).toHaveTextContent('8 of 10 correct')
    expect(first).toHaveTextContent('10 questions')
    expect(first).toHaveTextContent('12 min')
    expect(screen.getByText('Showing 2 of 2')).toBeInTheDocument()
  })

  it('shows the name the server worked out: the title, else the topic, else "Mixed quiz"', async () => {
    getHistory.mockResolvedValue(page([item(3, { title: 'Midterm prep' }), item(2), item(1, { topic: null })]))
    renderPage()
    const rows = await screen.findAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('Midterm prep')
    expect(rows[1]).toHaveTextContent('Databases')
    expect(rows[2]).toHaveTextContent('Mixed quiz')
  })

  it('completed quizzes link to Review and to a Similar quiz pre-filled with the same topic and difficulty', async () => {
    renderPage()
    const first = (await screen.findAllByRole('listitem'))[0]

    expect(within(first).getByRole('link', { name: 'Review' })).toHaveAttribute('href', '/results/2')
    expect(within(first).getByRole('link', { name: 'Similar quiz' })).toHaveAttribute(
      'href',
      '/quiz/setup?topic=Databases&difficulty=easy',
    )
  })

  it('a similar quiz after a mixed quiz does not invent a topic', async () => {
    renderPage()
    const second = (await screen.findAllByRole('listitem'))[1]
    expect(within(second).getByRole('link', { name: 'Similar quiz' })).toHaveAttribute(
      'href',
      '/quiz/setup?difficulty=easy',
    )
  })

  it('an unfinished quiz offers Resume, and has no score', async () => {
    getHistory.mockResolvedValue(
      page([
        item(5, {
          status: 'in_progress',
          score_percentage: null,
          correct_count: null,
          completed_at: null,
          time_taken_seconds: null,
        }),
      ]),
    )
    renderPage()
    const row = (await screen.findAllByRole('listitem'))[0]

    expect(within(row).getByRole('link', { name: 'Resume' })).toHaveAttribute('href', '/quiz/5')
    expect(row).toHaveTextContent('In progress')
    expect(within(row).queryByRole('link', { name: 'Review' })).not.toBeInTheDocument()
    expect(row).not.toHaveTextContent('%')
  })

  it('asks for the first page of ten, with no filters', async () => {
    renderPage()
    await screen.findAllByRole('listitem')
    expect(getHistory).toHaveBeenCalledWith({
      status: undefined,
      topic: '',
      limit: 10,
      offset: 0,
    })
  })

  it('filters by status and by topic, starting again from the top each time', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByRole('listitem')

    await user.selectOptions(screen.getByLabelText('Show'), 'completed')
    await waitFor(() =>
      expect(getHistory).toHaveBeenLastCalledWith({
        status: 'completed',
        topic: '',
        limit: 10,
        offset: 0,
      }),
    )

    await user.selectOptions(screen.getByLabelText('Topic'), 'Python Basics')
    await waitFor(() =>
      expect(getHistory).toHaveBeenLastCalledWith({
        status: 'completed',
        topic: 'Python Basics',
        limit: 10,
        offset: 0,
      }),
    )
  })

  it('offers every topic in the bank in the topic filter', async () => {
    renderPage()
    await screen.findAllByRole('listitem')
    const options = within(screen.getByLabelText('Topic'))
      .getAllByRole('option')
      .map((o) => o.textContent)
    expect(options).toEqual(['Any topic', 'Databases', 'Python Basics'])
  })

  it('hides the topic filter, but keeps the list, if the topics cannot be loaded', async () => {
    getTopics.mockRejectedValue(new Error('offline'))
    renderPage()
    await screen.findAllByRole('listitem')
    expect(screen.queryByLabelText('Topic')).not.toBeInTheDocument()
  })

  it('shows a first-time message with a link to start a quiz', async () => {
    getHistory.mockResolvedValue(page([]))
    renderPage()
    expect(await screen.findByText('You have no quizzes to show here yet.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Start a quiz' })).toHaveAttribute('href', '/quiz/setup')
  })

  it('says the filters match nothing, rather than that no quiz was ever taken', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByRole('listitem')

    getHistory.mockResolvedValue(page([]))
    await user.selectOptions(screen.getByLabelText('Show'), 'in_progress')

    expect(await screen.findByText('No quizzes match these filters.')).toBeInTheDocument()
  })

  it('loads the next page when asked, adds it to the list and hides the button at the end', async () => {
    const user = userEvent.setup()
    getHistory.mockResolvedValueOnce(page([item(3), item(2)], 3))
    renderPage()
    await screen.findAllByRole('listitem')
    expect(screen.getByText('Showing 2 of 3')).toBeInTheDocument()

    getHistory.mockResolvedValueOnce(page([item(1)], 3))
    await user.click(screen.getByRole('button', { name: 'Load more' }))

    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(3))
    expect(getHistory).toHaveBeenLastCalledWith({
      status: undefined,
      topic: '',
      limit: 10,
      offset: 2,
    })
    expect(screen.getByText('Showing 3 of 3')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
  })

  it('does not offer to load more when everything is already shown', async () => {
    renderPage()
    await screen.findAllByRole('listitem')
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
  })

  it('keeps the list and shows an alert when loading more fails, and a retry works', async () => {
    const user = userEvent.setup()
    getHistory.mockResolvedValueOnce(page([item(3), item(2)], 3))
    renderPage()
    await screen.findAllByRole('listitem')

    getHistory.mockRejectedValueOnce(new Error('offline'))
    await user.click(screen.getByRole('button', { name: 'Load more' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not load more/)
    expect(screen.getAllByRole('listitem')).toHaveLength(2)

    getHistory.mockResolvedValueOnce(page([item(1)], 3))
    await user.click(screen.getByRole('button', { name: 'Load more' }))
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(3))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows an alert, not an empty-state message, when the first load fails', async () => {
    getHistory.mockRejectedValue(new Error('offline'))
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not load your quiz history/)
    expect(screen.queryByText('You have no quizzes to show here yet.')).not.toBeInTheDocument()
  })

  it('recovers after a failure when a filter is changed', async () => {
    const user = userEvent.setup()
    getHistory.mockRejectedValueOnce(new Error('offline'))
    renderPage()
    await screen.findByRole('alert')

    await user.selectOptions(screen.getByLabelText('Show'), 'completed')

    expect(await screen.findAllByRole('listitem')).toHaveLength(2)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('ignores a slow answer for a filter the student has already left', async () => {
    const user = userEvent.setup()
    let resolveSlow: (value: QuizHistoryResponse) => void = () => undefined
    getHistory.mockResolvedValueOnce(page([item(1)]))
    renderPage()
    await screen.findAllByRole('listitem')

    getHistory.mockReturnValueOnce(new Promise((resolve) => (resolveSlow = resolve))) // "completed": slow
    await user.selectOptions(screen.getByLabelText('Show'), 'completed')
    getHistory.mockResolvedValueOnce(page([item(9, { topic: 'Fast answer' })])) // "in progress": quick
    await user.selectOptions(screen.getByLabelText('Show'), 'in_progress')
    await screen.findByText('Fast answer')

    await act(async () => resolveSlow(page([item(8, { topic: 'Slow answer' })])))

    expect(screen.queryByText('Slow answer')).not.toBeInTheDocument()
    expect(screen.getByText('Fast answer')).toBeInTheDocument()
  })

  it('ignores a "load more" that finishes after the filter changed', async () => {
    const user = userEvent.setup()
    let resolveMore: (value: QuizHistoryResponse) => void = () => undefined
    getHistory.mockResolvedValueOnce(page([item(3), item(2)], 3))
    renderPage()
    await screen.findAllByRole('listitem')

    getHistory.mockReturnValueOnce(new Promise((resolve) => (resolveMore = resolve)))
    await user.click(screen.getByRole('button', { name: 'Load more' }))
    expect(screen.getByRole('button', { name: 'Loading…' })).toBeDisabled()

    getHistory.mockResolvedValueOnce(page([item(7, { topic: 'Other list' })]))
    await user.selectOptions(screen.getByLabelText('Show'), 'completed')
    await screen.findByText('Other list')

    await act(async () => resolveMore(page([item(1, { topic: 'Late extra' })], 3)))

    expect(screen.queryByText('Late extra')).not.toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
  })

  it('shows "Loading" rather than the old list while a new filter is fetched', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByRole('listitem')

    getHistory.mockReturnValueOnce(new Promise(() => undefined)) // never answers
    await user.selectOptions(screen.getByLabelText('Show'), 'completed')

    expect(screen.getByText('Loading history…')).toBeInTheDocument()
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
  })

  it('ignores a late "load more" even if the student has gone back to the same filter since', async () => {
    const user = userEvent.setup()
    let resolveMore: (value: QuizHistoryResponse) => void = () => undefined
    getHistory.mockResolvedValueOnce(page([item(3), item(2)], 3))
    renderPage()
    await screen.findAllByRole('listitem')

    getHistory.mockReturnValueOnce(new Promise((resolve) => (resolveMore = resolve)))
    await user.click(screen.getByRole('button', { name: 'Load more' }))

    getHistory.mockResolvedValueOnce(page([item(7, { topic: 'Other list' })]))
    await user.selectOptions(screen.getByLabelText('Show'), 'completed')
    await screen.findByText('Other list')
    getHistory.mockResolvedValueOnce(page([item(3), item(2)], 3))
    await user.selectOptions(screen.getByLabelText('Show'), 'all')
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2))

    await act(async () => resolveMore(page([item(1, { topic: 'Late extra' })], 3)))

    expect(screen.queryByText('Late extra')).not.toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
  })
  describe('exporting', () => {
    it('downloads every quiz that matches the filters, not just the ones on screen', async () => {
      const user = userEvent.setup()
      const all = Array.from({ length: 150 }, (_, i) => item(150 - i))
      getHistory.mockImplementation(async ({ limit = 20, offset = 0 } = {}) =>
        page(all.slice(offset, offset + limit), 150),
      )
      renderPage()
      await screen.findByText('Showing 10 of 150')

      await user.click(screen.getByRole('button', { name: 'Export CSV' }))

      await waitFor(() => expect(downloadTextFile).toHaveBeenCalledTimes(1))
      const [filename, text] = downloadTextFile.mock.calls[0]
      expect(filename).toBe('studyforge-history.csv')
      expect(text.trim().split('\r\n')).toHaveLength(151) // header + 150 quizzes
      expect(getHistory).toHaveBeenCalledWith(expect.objectContaining({ limit: 100, offset: 0 }))
      expect(getHistory).toHaveBeenCalledWith(expect.objectContaining({ limit: 100, offset: 100 }))
    })

    it('exports with the filters the student chose', async () => {
      const user = userEvent.setup()
      renderPage()
      await screen.findByText('Showing 2 of 2')
      await user.selectOptions(screen.getByLabelText('Show'), 'completed')
      await screen.findByText('Showing 2 of 2')
      getHistory.mockClear()

      await user.click(screen.getByRole('button', { name: 'Export CSV' }))

      await waitFor(() => expect(downloadTextFile).toHaveBeenCalled())
      expect(getHistory).toHaveBeenCalledWith(expect.objectContaining({ status: 'completed', limit: 100, offset: 0 }))
    })

    it('stops instead of looping forever if the server runs out of rows early', async () => {
      const user = userEvent.setup()
      getHistory.mockImplementation(async ({ offset = 0 } = {}) => page(offset === 0 ? [item(1), item(2)] : [], 50))
      renderPage()
      await screen.findByText('Showing 2 of 50')

      await user.click(screen.getByRole('button', { name: 'Export CSV' }))

      await waitFor(() => expect(downloadTextFile).toHaveBeenCalledTimes(1))
      expect(downloadTextFile.mock.calls[0][1].trim().split('\r\n')).toHaveLength(3)
    })

    it('says so, and keeps the list, when the export fails; the next try can work', async () => {
      const user = userEvent.setup()
      renderPage()
      await screen.findByText('Showing 2 of 2')
      getHistory.mockRejectedValueOnce(new Error('down'))

      await user.click(screen.getByRole('button', { name: 'Export CSV' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('Could not export your history')
      expect(downloadTextFile).not.toHaveBeenCalled()
      expect(screen.getAllByRole('listitem')).toHaveLength(2)
      expect(screen.getByText('Showing 2 of 2')).toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: 'Export CSV' }))
      await waitFor(() => expect(downloadTextFile).toHaveBeenCalledTimes(1))
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('offers no export when there is nothing to export', async () => {
      getHistory.mockResolvedValue(page([]))
      renderPage()
      await screen.findByText('You have no quizzes to show here yet.')
      expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument()
    })
  })
})

// --- managing quizzes (0.20.4) ----------------------------------------------------------------------------------------

function renderWithQuizPage() {
  return render(
    <MemoryRouter initialEntries={['/history']}>
      <Routes>
        <Route path="/history" element={<History />} />
        <Route path="/quiz/:quizId" element={<p>quiz page</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

const row = async (index: number) => (await screen.findAllByRole('listitem'))[index]
const ok = { id: 1 } as never

describe('searching and the archive view', () => {
  it('searches after typing stops, not on every key, and starts from the top', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByRole('listitem')
    getHistory.mockClear()

    await user.type(screen.getByLabelText('Search'), 'heaps')
    expect(getHistory).not.toHaveBeenCalled() // still inside the 300 ms wait
    await waitFor(() => expect(getHistory).toHaveBeenCalledOnce())
    expect(getHistory).toHaveBeenCalledWith({
      status: undefined,
      topic: '',
      q: 'heaps',
      archived: undefined,
      limit: 10,
      offset: 0,
    })
  })

  it('does not search for spaces alone', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByRole('listitem')
    getHistory.mockClear()
    await user.type(screen.getByLabelText('Search'), '   ')
    await new Promise((resolve) => setTimeout(resolve, 450))
    expect(getHistory).not.toHaveBeenCalled()
  })

  it('shows archived quizzes only, or both, when asked', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByRole('listitem')

    await user.selectOptions(screen.getByLabelText('Archive'), 'only')
    await waitFor(() =>
      expect(getHistory).toHaveBeenLastCalledWith(expect.objectContaining({ archived: 'only', offset: 0 })),
    )
    await user.selectOptions(screen.getByLabelText('Archive'), 'include')
    await waitFor(() => expect(getHistory).toHaveBeenLastCalledWith(expect.objectContaining({ archived: 'include' })))
  })

  it('labels an archived quiz and offers Restore instead of Archive', async () => {
    getHistory.mockResolvedValue(page([item(4, { archived: true })]))
    renderPage()
    const archivedRow = await row(0)
    expect(archivedRow).toHaveTextContent('Archived')
    expect(within(archivedRow).getByRole('button', { name: 'Restore' })).toBeInTheDocument()
    expect(within(archivedRow).queryByRole('button', { name: 'Archive' })).not.toBeInTheDocument()
  })

  it('says the search matches nothing, rather than that no quiz was ever taken', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByRole('listitem')
    getHistory.mockResolvedValue(page([]))
    await user.type(screen.getByLabelText('Search'), 'zzz')
    expect(await screen.findByText('No quizzes match these filters.')).toBeInTheDocument()
  })
})

describe('row actions', () => {
  it('renames: Rename opens a box with the current title, Enter saves, and the list is fetched again', async () => {
    const user = userEvent.setup()
    getHistory.mockResolvedValue(page([item(2, { title: 'Old name' })]))
    updateQuiz.mockResolvedValue(ok)
    renderPage()
    const first = await row(0)

    await user.click(within(first).getByRole('button', { name: 'Rename' }))
    const box = within(first).getByLabelText('Quiz name')
    expect(box).toHaveValue('Old name')
    await user.clear(box)
    await user.type(box, 'New name{Enter}')

    expect(updateQuiz).toHaveBeenCalledWith(2, { title: 'New name' })
    expect(await screen.findByRole('status')).toHaveTextContent('Renamed.')
    await waitFor(() => expect(getHistory).toHaveBeenCalledTimes(2))
    expect(within(first).queryByLabelText('Quiz name')).not.toBeInTheDocument() // the box closed
  })

  it('Escape cancels a rename without asking the server, and Cancel does too', async () => {
    const user = userEvent.setup()
    renderPage()
    const first = await row(0)
    await user.click(within(first).getByRole('button', { name: 'Rename' }))
    await user.type(within(first).getByLabelText('Quiz name'), 'abc{Escape}')
    expect(within(first).queryByLabelText('Quiz name')).not.toBeInTheDocument()

    await user.click(within(first).getByRole('button', { name: 'Rename' }))
    await user.click(within(first).getByRole('button', { name: 'Cancel' }))
    expect(within(first).queryByLabelText('Quiz name')).not.toBeInTheDocument()
    expect(updateQuiz).not.toHaveBeenCalled()
  })

  it('a blank name is sent as blank, which clears the title on the server', async () => {
    const user = userEvent.setup()
    getHistory.mockResolvedValue(page([item(2, { title: 'Old name' })]))
    updateQuiz.mockResolvedValue(ok)
    renderPage()
    const first = await row(0)
    await user.click(within(first).getByRole('button', { name: 'Rename' }))
    await user.clear(within(first).getByLabelText('Quiz name'))
    await user.click(within(first).getByRole('button', { name: 'Save' }))
    expect(updateQuiz).toHaveBeenCalledWith(2, { title: '' })
  })

  it('archives, says so, and Undo restores it', async () => {
    const user = userEvent.setup()
    updateQuiz.mockResolvedValue(ok)
    renderPage()
    await user.click(within(await row(0)).getByRole('button', { name: 'Archive' }))

    expect(updateQuiz).toHaveBeenCalledWith(2, { archived: true })
    const status = await screen.findByRole('status')
    expect(status).toHaveTextContent('Archived “Databases”.')

    bulkQuizzes.mockResolvedValue({ affected: 1, skipped: 0 })
    await user.click(within(status).getByRole('button', { name: 'Undo' }))
    expect(bulkQuizzes).toHaveBeenCalledWith([2], 'restore')
    expect(await screen.findByText('1 quiz restored.')).toBeInTheDocument()
  })

  it('restores an archived quiz', async () => {
    const user = userEvent.setup()
    getHistory.mockResolvedValue(page([item(4, { archived: true })]))
    updateQuiz.mockResolvedValue(ok)
    renderPage()
    await user.click(within(await row(0)).getByRole('button', { name: 'Restore' }))
    expect(updateQuiz).toHaveBeenCalledWith(4, { archived: false })
  })

  it('asks before deleting, and only deletes after "Yes, delete"', async () => {
    const user = userEvent.setup()
    deleteQuiz.mockResolvedValue()
    renderPage()
    const first = await row(0)

    await user.click(within(first).getByRole('button', { name: 'Delete' }))
    expect(within(first).getByText('Delete this quiz? This cannot be undone.')).toBeInTheDocument()
    expect(deleteQuiz).not.toHaveBeenCalled()

    await user.click(within(first).getByRole('button', { name: 'Keep it' }))
    expect(within(first).queryByText(/cannot be undone/)).not.toBeInTheDocument()
    expect(deleteQuiz).not.toHaveBeenCalled()

    await user.click(within(first).getByRole('button', { name: 'Delete' }))
    await user.click(within(first).getByRole('button', { name: 'Yes, delete' }))
    expect(deleteQuiz).toHaveBeenCalledExactlyOnceWith(2)
    expect(await screen.findByText('Deleted “Databases”.')).toBeInTheDocument()
  })

  it('Retake starts a new quiz with the same questions and opens it', async () => {
    const user = userEvent.setup()
    retakeQuiz.mockResolvedValue({ id: 88 } as never)
    renderWithQuizPage()
    await user.click(within(await row(0)).getByRole('button', { name: 'Retake' }))
    expect(retakeQuiz).toHaveBeenCalledWith(2)
    expect(await screen.findByText('quiz page')).toBeInTheDocument()
  })

  it('an unfinished quiz offers no Retake', async () => {
    getHistory.mockResolvedValue(
      page([
        item(5, {
          status: 'in_progress',
          score_percentage: null,
          correct_count: null,
        }),
      ]),
    )
    renderPage()
    expect(within(await row(0)).queryByRole('button', { name: 'Retake' })).not.toBeInTheDocument()
  })

  it('a double click runs the action once, and every button is disabled while it runs', async () => {
    const user = userEvent.setup()
    let finish: () => void = () => undefined
    deleteQuiz.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)))
    renderPage()
    const first = await row(0)
    await user.click(within(first).getByRole('button', { name: 'Delete' }))
    await user.click(within(first).getByRole('button', { name: 'Yes, delete' }))

    const second = await row(1)
    expect(within(second).getByRole('button', { name: 'Delete' })).toBeDisabled() // another row cannot start something meanwhile
    expect(within(second).getByRole('button', { name: 'Archive' })).toBeDisabled()
    await user.dblClick(within(second).getByRole('button', { name: 'Retake' }))
    expect(retakeQuiz).not.toHaveBeenCalled()
    expect(deleteQuiz).toHaveBeenCalledOnce()

    await act(async () => finish())
    await waitFor(() => expect(within(second).getByRole('button', { name: 'Delete' })).toBeEnabled())
  })

  it("shows the server's refusal or a plain message, and keeps the list, when an action fails", async () => {
    const user = userEvent.setup()
    deleteQuiz.mockRejectedValue(new Error('Network Error'))
    renderPage()
    const first = await row(0)
    await user.click(within(first).getByRole('button', { name: 'Delete' }))
    await user.click(within(first).getByRole('button', { name: 'Yes, delete' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not delete the quiz. Try again.')
    expect(await screen.findAllByRole('listitem')).toHaveLength(2) // nothing vanished
    expect(getHistory).toHaveBeenCalledTimes(1) // and no pointless reload
  })

  it('a failed action leaves the buttons usable again', async () => {
    const user = userEvent.setup()
    updateQuiz.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValue(ok)
    renderPage()
    const first = await row(0)
    await user.click(within(first).getByRole('button', { name: 'Archive' }))
    await screen.findByRole('alert')
    await user.click(within(first).getByRole('button', { name: 'Archive' }))
    expect(updateQuiz).toHaveBeenCalledTimes(2)
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })
})

describe('selecting several quizzes', () => {
  it('shows a bar with the count once something is selected, and Clear removes it', async () => {
    const user = userEvent.setup()
    renderPage()
    expect(screen.queryByRole('region', { name: 'Selected quizzes' })).not.toBeInTheDocument()
    await user.click(await screen.findByLabelText('Select Databases'))
    const bar = screen.getByRole('region', { name: 'Selected quizzes' })
    expect(bar).toHaveTextContent('1 selected')
    await user.click(within(bar).getByRole('button', { name: 'Clear selection' }))
    expect(screen.queryByRole('region', { name: 'Selected quizzes' })).not.toBeInTheDocument()
  })

  it('selects every quiz on the page, and unselects them again', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByRole('listitem')
    await user.click(screen.getByLabelText('Select all on this page'))
    expect(screen.getByRole('region', { name: 'Selected quizzes' })).toHaveTextContent('2 selected')
    await user.click(screen.getByLabelText('Select all on this page'))
    expect(screen.queryByRole('region', { name: 'Selected quizzes' })).not.toBeInTheDocument()
  })

  it('archives the selected quizzes and reports how many', async () => {
    const user = userEvent.setup()
    bulkQuizzes.mockResolvedValue({ affected: 2, skipped: 0 })
    renderPage()
    await screen.findAllByRole('listitem')
    await user.click(screen.getByLabelText('Select all on this page'))
    await user.click(screen.getByRole('button', { name: 'Archive selected' }))
    expect(bulkQuizzes).toHaveBeenCalledWith([2, 1], 'archive')
    expect(await screen.findByText(/2 quizzes archived\./)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Selected quizzes' })).not.toBeInTheDocument() // the selection is spent
  })

  it('mentions quizzes that could not be changed', async () => {
    const user = userEvent.setup()
    bulkQuizzes.mockResolvedValue({ affected: 1, skipped: 1 })
    renderPage()
    await user.click(await screen.findByLabelText('Select Databases'))
    await user.click(screen.getByRole('button', { name: 'Archive selected' }))
    expect(await screen.findByText(/1 quiz archived\. 1 could not be changed\./)).toBeInTheDocument()
  })

  it('asks before deleting several, and Keep them cancels', async () => {
    const user = userEvent.setup()
    bulkQuizzes.mockResolvedValue({ affected: 2, skipped: 0 })
    renderPage()
    await screen.findAllByRole('listitem')
    await user.click(screen.getByLabelText('Select all on this page'))
    await user.click(screen.getByRole('button', { name: 'Delete selected' }))
    expect(screen.getByText(/these 2 quizzes\? This cannot be undone\./)).toBeInTheDocument()
    expect(bulkQuizzes).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Keep them' }))
    expect(bulkQuizzes).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Delete selected' }))
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }))
    expect(bulkQuizzes).toHaveBeenCalledExactlyOnceWith([2, 1], 'delete')
  })

  it('offers Restore selected in the archive view and Archive selected otherwise, never the wrong one', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByLabelText('Select Databases'))
    expect(screen.getByRole('button', { name: 'Archive selected' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Restore selected' })).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Archive'), 'only')
    await user.click(await screen.findByLabelText('Select Databases'))
    expect(screen.getByRole('button', { name: 'Restore selected' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Archive selected' })).not.toBeInTheDocument()
  })

  it('forgets the selection when the filters change, so nothing unseen is acted on', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByLabelText('Select Databases'))
    await user.selectOptions(screen.getByLabelText('Show'), 'completed')
    await screen.findAllByRole('listitem')
    expect(screen.queryByRole('region', { name: 'Selected quizzes' })).not.toBeInTheDocument()
  })

  it('only acts on quizzes that are still on screen after the list was fetched again', async () => {
    const user = userEvent.setup()
    updateQuiz.mockResolvedValue(ok)
    bulkQuizzes.mockResolvedValue({ affected: 1, skipped: 0 })
    renderPage()
    await user.click(await screen.findByLabelText('Select Databases')) // quiz 2 selected
    getHistory.mockResolvedValue(page([item(1, { topic: null })])) // after an action quiz 2 is gone from the list
    await user.click(within(await row(1)).getByRole('button', { name: 'Archive' })) // archives quiz 1 (row action)
    await screen.findByRole('status')
    expect(screen.queryByRole('region', { name: 'Selected quizzes' })).not.toBeInTheDocument() // the selection is cleared after an action
  })

  it('a double click on a bulk button acts once', async () => {
    const user = userEvent.setup()
    let finish: (value: { affected: number; skipped: number }) => void = () => undefined
    bulkQuizzes.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    renderPage()
    await user.click(await screen.findByLabelText('Select Databases'))
    await user.dblClick(screen.getByRole('button', { name: 'Archive selected' }))
    expect(bulkQuizzes).toHaveBeenCalledOnce()
    await act(async () => finish({ affected: 1, skipped: 0 }))
  })
})

describe('things that must not cross over (0.20.4)', () => {
  it('acts on the selected quizzes only, not on the whole page', async () => {
    const user = userEvent.setup()
    bulkQuizzes.mockResolvedValue({ affected: 1, skipped: 0 })
    renderPage()
    await screen.findAllByRole('listitem')
    await user.click(screen.getByLabelText('Select Mixed quiz')) // only quiz 1, not quiz 2
    await user.click(screen.getByRole('button', { name: 'Archive selected' }))
    expect(bulkQuizzes).toHaveBeenCalledWith([1], 'archive')
  })

  it('offers Undo after archiving only: never after a restore or a delete', async () => {
    const user = userEvent.setup()
    bulkQuizzes.mockResolvedValueOnce({ affected: 1, skipped: 0 }).mockResolvedValueOnce({ affected: 1, skipped: 0 })
    renderPage()
    await user.click(await screen.findByLabelText('Select Databases'))
    await user.click(screen.getByRole('button', { name: 'Delete selected' }))
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }))
    expect(await screen.findByText('1 quiz deleted.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Archive'), 'include')
    await user.click(await screen.findByLabelText('Select Databases'))
    await user.click(screen.getByRole('button', { name: 'Restore selected' }))
    expect(await screen.findByText('1 quiz restored.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
  })

  it('shows "Loading" rather than the old list while a new search is fetched', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByRole('listitem')
    getHistory.mockReturnValueOnce(new Promise(() => undefined))
    await user.type(screen.getByLabelText('Search'), 'x')
    expect(await screen.findByText('Loading history…')).toBeInTheDocument()
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
  })

  it('shows "Loading" rather than the old list while another archive view is fetched', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByRole('listitem')
    getHistory.mockReturnValueOnce(new Promise(() => undefined))
    await user.selectOptions(screen.getByLabelText('Archive'), 'only')
    expect(screen.getByText('Loading history…')).toBeInTheDocument()
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
  })

  it('ignores a slow answer for a search the student has already changed', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByRole('listitem')
    let resolveSlow: (value: QuizHistoryResponse) => void = () => undefined
    getHistory.mockReturnValueOnce(new Promise((resolve) => (resolveSlow = resolve))) // "ab": slow
    await user.type(screen.getByLabelText('Search'), 'ab')
    await waitFor(() => expect(getHistory).toHaveBeenCalledTimes(2))
    getHistory.mockResolvedValueOnce(page([item(9, { title: 'Fast answer' })])) // "abc": quick
    await user.type(screen.getByLabelText('Search'), 'c')
    await screen.findByText('Fast answer')

    await act(async () => resolveSlow(page([item(8, { title: 'Slow answer' })])))
    expect(screen.queryByText('Slow answer')).not.toBeInTheDocument()
  })

  it('ignores a "load more" that finishes after an action reloaded the list', async () => {
    const user = userEvent.setup()
    let resolveMore: (value: QuizHistoryResponse) => void = () => undefined
    getHistory.mockResolvedValueOnce(page([item(3), item(2)], 3))
    updateQuiz.mockResolvedValue(ok)
    renderPage()
    await screen.findAllByRole('listitem')

    getHistory.mockReturnValueOnce(new Promise((resolve) => (resolveMore = resolve)))
    await user.click(screen.getByRole('button', { name: 'Load more' }))
    getHistory.mockResolvedValueOnce(page([item(2, { title: 'After reload' })]))
    await user.click(within(await row(0)).getByRole('button', { name: 'Archive' }))
    await screen.findByText('After reload')

    await act(async () => resolveMore(page([item(1, { title: 'Late extra' })], 3)))
    expect(screen.queryByText('Late extra')).not.toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(1) // just the reloaded list, nothing appended
  })
})

describe('an empty list when everything is archived', () => {
  it('does not claim that no quiz was ever taken, and points to the archive', async () => {
    getHistory.mockResolvedValue(page([]))
    renderPage()
    expect(await screen.findByText(/Choose “Archived” under Archive to see them/)).toBeInTheDocument()
  })

  it('does not show that hint once a filter or the archive view is chosen', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByRole('listitem')
    getHistory.mockResolvedValue(page([]))
    await user.selectOptions(screen.getByLabelText('Archive'), 'only')
    expect(await screen.findByText('No quizzes match these filters.')).toBeInTheDocument()
    expect(screen.queryByText(/Choose “Archived”/)).not.toBeInTheDocument()
  })
})

describe('History page: leaving and repeated clicks', () => {
  it('does not pull you back to a retake that arrives after you have gone', async () => {
    const user = userEvent.setup({ delay: null })
    const slow = deferred<never>()
    retakeQuiz.mockReturnValue(slow.promise)
    render(
      <MemoryRouter initialEntries={['/history']}>
        <Link to="/elsewhere">leave</Link>
        <Routes>
          <Route path="/history" element={<History />} />
          <Route path="/quiz/:quizId" element={<p>Exam page</p>} />
          <Route path="/elsewhere" element={<p>Elsewhere</p>} />
        </Routes>
      </MemoryRouter>,
    )

    await user.click((await screen.findAllByRole('button', { name: 'Retake' }))[0])
    await user.click(screen.getByRole('link', { name: 'leave' }))
    await act(async () => slow.resolve({ id: 88 } as never))

    expect(screen.getByText('Elsewhere')).toBeInTheDocument()
  })

  it('puts focus on "Keep it" when asking, and back on "Delete" when kept', async () => {
    const user = userEvent.setup({ delay: null })
    renderPage()
    const first = (await screen.findAllByRole('listitem'))[0]

    await user.click(within(first).getByRole('button', { name: 'Delete' }))
    expect(within(first).getByRole('button', { name: 'Keep it' })).toHaveFocus()

    await user.click(within(first).getByRole('button', { name: 'Keep it' }))
    expect(within(first).getByRole('button', { name: 'Delete' })).toHaveFocus()
  })

  it('ignores the second click of a double click on "Yes, delete"', async () => {
    const user = userEvent.setup({ delay: null })
    deleteQuiz.mockReset().mockResolvedValue(undefined as never)
    renderPage()
    const first = (await screen.findAllByRole('listitem'))[0]
    await user.click(within(first).getByRole('button', { name: 'Delete' }))

    fireEvent.click(within(first).getByRole('button', { name: 'Yes, delete' }), { detail: 2 })
    fireEvent.click(within(first).getByRole('button', { name: 'Keep it' }), { detail: 2 })

    expect(deleteQuiz).not.toHaveBeenCalled()
    expect(within(first).getByRole('alertdialog')).toBeInTheDocument()
  })

  it('does the same for deleting several: safe button focused, repeated click ignored, focus given back', async () => {
    const user = userEvent.setup({ delay: null })
    renderPage()
    await user.click(await screen.findByLabelText('Select all on this page'))

    await user.click(screen.getByRole('button', { name: 'Delete selected' }))
    expect(screen.getByRole('button', { name: 'Keep them' })).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }), { detail: 2 })
    fireEvent.click(screen.getByRole('button', { name: 'Keep them' }), { detail: 2 })
    expect(bulkQuizzes).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Keep them' }))
    expect(screen.getByRole('button', { name: 'Delete selected' })).toHaveFocus()
  })
})

describe('History page: confirming from the keyboard', () => {
  it('deletes when "Yes, delete" is pressed with a key, which counts no clicks', async () => {
    const user = userEvent.setup({ delay: null })
    deleteQuiz.mockReset().mockResolvedValue(undefined as never)
    renderPage()
    const first = (await screen.findAllByRole('listitem'))[0]
    await user.click(within(first).getByRole('button', { name: 'Delete' }))

    await user.tab({ shift: true })
    expect(within(first).getByRole('button', { name: 'Yes, delete' })).toHaveFocus()
    await user.keyboard('{Enter}')

    expect(deleteQuiz).toHaveBeenCalledExactlyOnceWith(2)
  })

  it('does not take focus back again when the selection bar next appears', async () => {
    const user = userEvent.setup({ delay: null })
    renderPage()
    const all = await screen.findByLabelText('Select all on this page')
    await user.click(all)
    await user.click(screen.getByRole('button', { name: 'Delete selected' }))
    await user.click(screen.getByRole('button', { name: 'Keep them' }))
    await user.click(screen.getByRole('button', { name: 'Clear selection' }))

    await user.click(all)

    expect(all).toHaveFocus()
  })
})
