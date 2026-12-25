import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, type AxiosResponse } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as codingApi from '../../services/codingApi'
import type { CodeSubmission, CodingQuestionPublic, SubmissionHistoryItem } from '../../types/Coding'
import { Coding } from './Coding'

vi.mock('../../services/codingApi', () => ({
  getCodingStatus: vi.fn(),
  getCodingQuestions: vi.fn(),
  getCodingQuestion: vi.fn(),
  submitCode: vi.fn(),
  getCodingSubmissions: vi.fn(),
}))

const getCodingStatus = vi.mocked(codingApi.getCodingStatus)
const getCodingQuestions = vi.mocked(codingApi.getCodingQuestions)
const getCodingQuestion = vi.mocked(codingApi.getCodingQuestion)
const submitCode = vi.mocked(codingApi.submitCode)
const getCodingSubmissions = vi.mocked(codingApi.getCodingSubmissions)

const SUM_EVEN: CodingQuestionPublic = {
  id: 1,
  title: 'Sum of even numbers',
  difficulty: 'easy',
  function_name: 'sum_even',
  prompt: 'Write sum_even(numbers).',
  starter_code: 'def sum_even(numbers):\n    pass\n',
  examples: [
    { args: [[1, 2, 3, 4]], expected: 6 },
    { args: [[]], expected: 0 },
  ],
}
const PALINDROME: CodingQuestionPublic = {
  id: 2,
  title: 'Palindrome check',
  difficulty: 'medium',
  function_name: 'is_palindrome',
  prompt: 'Write is_palindrome(text).',
  starter_code: 'def is_palindrome(text):\n    pass\n',
  examples: [{ args: ['abba'], expected: true }],
}

const submission = (overrides: Partial<CodeSubmission> = {}): CodeSubmission => ({
  id: 1,
  status: 'passed',
  passed: 3,
  total: 3,
  feedback: 'All 3 tests passed.',
  duration_ms: 42,
  cases: [
    { index: 0, visible: true, ok: true, ran: true, args: [[1, 2, 3, 4]], expected: 6, got: 6, error: null },
    { index: 1, visible: true, ok: true, ran: true, args: [[]], expected: 0, got: 0, error: null },
    { index: 2, visible: false, ok: true, ran: true, args: null, expected: null, got: null, error: null },
  ],
  stdout: '',
  stderr: '',
  timed_out: false,
  created_at: '2026-12-01T00:00:00Z',
  ...overrides,
})

const deferred = <T,>() => {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

beforeEach(() => {
  getCodingStatus.mockReset().mockResolvedValue({ enabled: true, allowed: true })
  getCodingQuestions.mockReset().mockResolvedValue([SUM_EVEN, PALINDROME])
  getCodingQuestion.mockReset().mockImplementation(async (id) => (id === 1 ? SUM_EVEN : PALINDROME))
  submitCode.mockReset().mockResolvedValue(submission())
  getCodingSubmissions.mockReset().mockResolvedValue([])
})

afterEach(() => vi.restoreAllMocks())

const editor = () => screen.getByLabelText('Your code') as HTMLTextAreaElement
const runButton = () => screen.getByRole('button', { name: /Run tests|Running/ })

async function renderPage() {
  render(<Coding />)
  await screen.findByText('Write sum_even(numbers).')
}

describe('Coding page: loading', () => {
  it('shows the first problem, its two examples and the starter code', async () => {
    await renderPage()

    expect(screen.getByRole('heading', { name: 'Sum of even numbers' })).toBeInTheDocument()
    expect(screen.getByText('sum_even([1,2,3,4]) → 6')).toBeInTheDocument()
    expect(screen.getByText('sum_even([]) → 0')).toBeInTheDocument()
    expect(editor().value).toBe(SUM_EVEN.starter_code)
  })

  it('explains how to switch it on and disables Run when the backend has execution off', async () => {
    getCodingStatus.mockResolvedValue({ enabled: false, allowed: false })
    await renderPage()

    expect(screen.getByRole('note')).toHaveTextContent('CODE_EXECUTION_ENABLED=true')
    expect(runButton()).toBeDisabled()
  })

  it('tells an account that may not run code why, and disables Run', async () => {
    getCodingStatus.mockResolvedValue({ enabled: true, allowed: false })
    await renderPage()

    expect(await screen.findByRole('note')).toHaveTextContent('Only an owner of this server can run code')
    expect(runButton()).toBeDisabled()
    expect(editor().value).toBe(SUM_EVEN.starter_code) // the problem can still be read
  })

  it('says so inline when the backend cannot be reached, without hiding the page', async () => {
    getCodingStatus.mockRejectedValue(new Error('offline'))
    getCodingQuestions.mockRejectedValue(new Error('offline'))
    render(<Coding />)

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Coding' })).toBeInTheDocument()
  })
})

describe('Coding page: running code', () => {
  it('sends the edited code and shows the result with visible and hidden tests', async () => {
    const user = userEvent.setup()
    await renderPage()

    await user.clear(editor())
    await user.type(editor(), 'x = 1')
    await user.click(runButton())

    expect(submitCode).toHaveBeenCalledWith(1, 'x = 1')
    expect(await screen.findByText('Passed')).toBeInTheDocument()
    expect(screen.getByText('3 of 3 tests passed')).toBeInTheDocument()
    expect(screen.getByText('All 3 tests passed.')).toBeInTheDocument()
    expect(screen.getByText(/sum_even\(\[1,2,3,4\]\) returned 6/)).toBeInTheDocument()
    expect(screen.getByText('Hidden test 3')).toBeInTheDocument()
  })

  it('shows what was returned versus expected for a failing visible test, and only Fail for a hidden one', async () => {
    const user = userEvent.setup()
    submitCode.mockResolvedValue(
      submission({
        status: 'failed',
        passed: 1,
        feedback: '1 of 3 tests passed.',
        cases: [
          { index: 0, visible: true, ok: false, ran: true, args: [[1, 2, 3, 4]], expected: 6, got: 10, error: null },
          { index: 1, visible: true, ok: true, ran: true, args: [[]], expected: 0, got: 0, error: null },
          { index: 2, visible: false, ok: false, ran: true, args: null, expected: null, got: null, error: null },
        ],
      }),
    )
    await renderPage()

    await user.click(runButton())

    expect(await screen.findByText('Failed')).toBeInTheDocument()
    expect(screen.getByText(/returned 10/)).toBeInTheDocument()
    expect(screen.getByText(/\(expected 6\)/)).toBeInTheDocument()
    const hiddenRow = screen.getByText('Hidden test 3').closest('li') as HTMLElement
    expect(within(hiddenRow).getByText('Fail')).toBeInTheDocument()
  })

  it('shows "Not run" for tests that never executed, not a made-up failure', async () => {
    const user = userEvent.setup()
    submitCode.mockResolvedValue(
      submission({
        status: 'error',
        passed: 0,
        feedback: 'Your code has a syntax error (line 1).',
        cases: [
          { index: 0, visible: true, ok: false, ran: false, args: [[1, 2, 3, 4]], expected: 6, got: null, error: null },
          { index: 1, visible: false, ok: false, ran: false, args: null, expected: null, got: null, error: null },
        ],
      }),
    )
    await renderPage()

    await user.click(runButton())

    expect(await screen.findByText('Error')).toBeInTheDocument()
    expect(screen.getAllByText('Not run')).toHaveLength(2)
    expect(screen.queryByText(/returned null/)).not.toBeInTheDocument()
    expect(screen.queryByText('Fail')).not.toBeInTheDocument()
  })

  it('labels a timeout and shows the program output on demand', async () => {
    const user = userEvent.setup()
    submitCode.mockResolvedValue(submission({ status: 'timeout', passed: 0, timed_out: true, stdout: 'debug 1\n', feedback: 'Stopped.' }))
    await renderPage()

    await user.click(runButton())

    expect(await screen.findByText('Timed out')).toBeInTheDocument()
    expect(screen.getByText('Program output')).toBeInTheDocument()
    expect(screen.getByText(/debug 1/)).toBeInTheDocument()
  })

  it('shows the backend message inline when execution is off, and keeps the code', async () => {
    const user = userEvent.setup()
    const forbidden = new AxiosError('forbidden', 'ERR_BAD_REQUEST', undefined, undefined, {
      status: 403,
      data: { detail: 'Code execution is switched off.' },
    } as AxiosResponse)
    submitCode.mockRejectedValue(forbidden)
    await renderPage()
    await user.clear(editor())
    await user.type(editor(), 'keep me')

    await user.click(runButton())

    expect(await screen.findByRole('alert')).toHaveTextContent('Code execution is switched off.')
    expect(editor().value).toBe('keep me')
  })

  it('cannot run an empty editor, and a run in progress cannot be started twice', async () => {
    const user = userEvent.setup()
    const pending = deferred<CodeSubmission>()
    submitCode.mockReturnValue(pending.promise)
    await renderPage()

    await user.clear(editor())
    expect(runButton()).toBeDisabled()

    await user.type(editor(), 'x')
    await user.click(runButton())
    expect(screen.getByRole('button', { name: 'Running…' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Running…' }))

    expect(submitCode).toHaveBeenCalledTimes(1)
    pending.resolve(submission())
  })
})

describe('Coding page: the editor', () => {
  it('indents with Tab at the caret and leaves Shift+Tab alone', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.clear(editor())
    await user.type(editor(), 'def f():')
    editor().setSelectionRange(3, 3)

    await user.keyboard('{Tab}')

    expect(editor().value).toBe('def     f():')

    const shiftTab = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })
    editor().dispatchEvent(shiftTab)
    expect(shiftTab.defaultPrevented).toBe(false)
  })

  it('restores the starter code on request', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.clear(editor())
    await user.type(editor(), 'oops')

    await user.click(screen.getByRole('button', { name: 'Reset to starter code' }))

    expect(editor().value).toBe(SUM_EVEN.starter_code)
  })

  it('loads another problem into the editor and clears the old result', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(runButton())
    await screen.findByText('Passed')

    await user.click(screen.getByRole('button', { name: /Palindrome check/ }))

    expect(await screen.findByText('Write is_palindrome(text).')).toBeInTheDocument()
    expect(editor().value).toBe(PALINDROME.starter_code)
    expect(screen.queryByText('Passed')).not.toBeInTheDocument()
  })
})

describe('Coding page: late responses', () => {
  it("does not show a run's result under a different problem if the student switched while it ran", async () => {
    const user = userEvent.setup()
    const pending = deferred<CodeSubmission>()
    submitCode.mockReturnValue(pending.promise)
    await renderPage()

    await user.click(runButton()) // running problem 1 ...
    await user.click(screen.getByRole('button', { name: /Palindrome check/ })) // ... then switch to problem 2
    await screen.findByText('Write is_palindrome(text).')
    pending.resolve(submission()) // problem 1's result arrives late

    await vi.waitFor(() => expect(runButton()).toBeEnabled())
    expect(screen.queryByText('Passed')).not.toBeInTheDocument()
    expect(screen.queryByText(/is_palindrome\(\[1,2,3,4\]\)/)).not.toBeInTheDocument()
  })

  it('shows the problem the student clicked last when two loads overlap', async () => {
    const user = userEvent.setup()
    const slowFirst = deferred<CodingQuestionPublic>()
    getCodingQuestion.mockImplementation((id) => (id === 1 ? slowFirst.promise : Promise.resolve(PALINDROME)))
    render(<Coding />)
    await user.click(await screen.findByRole('button', { name: /Palindrome check/ }))
    await screen.findByText('Write is_palindrome(text).')

    slowFirst.resolve(SUM_EVEN) // the first (auto-selected) problem finally answers, after the click

    await vi.waitFor(() => expect(getCodingQuestion).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.getByText('Write is_palindrome(text).')).toBeInTheDocument()
    expect(editor().value).toBe(PALINDROME.starter_code)
  })
})

const attempt = (overrides: Partial<SubmissionHistoryItem> = {}): SubmissionHistoryItem => ({
  id: 1,
  status: 'passed',
  passed: 3,
  total: 3,
  feedback: 'All 3 tests passed.',
  duration_ms: 40,
  created_at: '2026-12-01T12:00:00Z',
  ...overrides,
})

const attemptsPanel = () => screen.getByRole('region', { name: 'Past attempts' })

describe('Coding page: past attempts', () => {
  it('lists the earlier attempts at the problem, newest first as the server sends them', async () => {
    getCodingSubmissions.mockResolvedValue([
      attempt({ id: 3, status: 'passed', passed: 3, total: 3 }),
      attempt({ id: 2, status: 'failed', passed: 1, total: 3 }),
      attempt({ id: 1, status: 'timeout', passed: 0, total: 3 }),
    ])
    await renderPage()

    const panel = within(await screen.findByRole('region', { name: 'Past attempts' }))
    await panel.findByText('3 of 3 tests')
    const rows = panel.getAllByRole('listitem')
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringMatching(/^Passed3 of 3 tests/),
      expect.stringMatching(/^Failed1 of 3 tests/),
      expect.stringMatching(/^Timed out0 of 3 tests/),
    ])
    expect(getCodingSubmissions).toHaveBeenCalledWith(1)
  })

  it('says so when there are none yet', async () => {
    await renderPage()
    expect(await within(attemptsPanel()).findByText(/No attempts yet/)).toBeInTheDocument()
  })

  it('shows a loading note until the list arrives', async () => {
    const pending = deferred<SubmissionHistoryItem[]>()
    getCodingSubmissions.mockReturnValue(pending.promise)
    await renderPage()
    expect(within(attemptsPanel()).getByText('Loading attempts…')).toBeInTheDocument()
    expect(within(attemptsPanel()).queryByText(/No attempts yet/)).not.toBeInTheDocument()

    pending.resolve([attempt({ passed: 2 })])
    expect(await within(attemptsPanel()).findByText('2 of 3 tests')).toBeInTheDocument()
    expect(within(attemptsPanel()).queryByText('Loading attempts…')).not.toBeInTheDocument()
  })

  it('asks for the attempts of the problem the student switches to, and drops the old list', async () => {
    const user = userEvent.setup()
    getCodingSubmissions.mockImplementation(async (id) =>
      id === 1 ? [attempt({ id: 1, passed: 2, total: 3 })] : [attempt({ id: 9, status: 'error', passed: 0, total: 5 })],
    )
    await renderPage()
    expect(await within(attemptsPanel()).findByText('2 of 3 tests')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Palindrome check/ }))
    expect(await within(attemptsPanel()).findByText('0 of 5 tests')).toBeInTheDocument()
    expect(within(attemptsPanel()).queryByText('2 of 3 tests')).not.toBeInTheDocument()
    expect(getCodingSubmissions).toHaveBeenLastCalledWith(2)
  })

  it('reloads the list after a run, so the new attempt appears', async () => {
    const user = userEvent.setup()
    getCodingSubmissions
      .mockResolvedValueOnce([])
      .mockResolvedValue([attempt({ id: 4, status: 'failed', passed: 1, total: 3 })])
    await renderPage()
    expect(await within(attemptsPanel()).findByText(/No attempts yet/)).toBeInTheDocument()

    await user.click(runButton())
    expect(await within(attemptsPanel()).findByText('1 of 3 tests')).toBeInTheDocument()
    expect(within(attemptsPanel()).queryByText(/No attempts yet/)).not.toBeInTheDocument()
    expect(getCodingSubmissions).toHaveBeenCalledTimes(2)
  })

  it('does not reload the list when a run fails', async () => {
    const user = userEvent.setup()
    submitCode.mockRejectedValue(new Error('boom'))
    await renderPage()
    await within(attemptsPanel()).findByText(/No attempts yet/)

    await user.click(runButton())
    await screen.findByRole('alert')
    expect(getCodingSubmissions).toHaveBeenCalledTimes(1)
  })

  it('says so when the list cannot be loaded, and the rest of the page still works', async () => {
    const user = userEvent.setup()
    getCodingSubmissions.mockRejectedValue(new Error('down'))
    await renderPage()

    expect(await within(attemptsPanel()).findByRole('alert')).toHaveTextContent('Could not load your past attempts.')
    expect(within(attemptsPanel()).queryByText(/No attempts yet/)).not.toBeInTheDocument()
    await user.click(runButton())
    expect(await screen.findByText('3 of 3 tests passed')).toBeInTheDocument()
  })

  it("ignores a slow list for the problem the student has already left", async () => {
    const user = userEvent.setup()
    const slowFirst = deferred<SubmissionHistoryItem[]>()
    getCodingSubmissions.mockImplementation((id) =>
      id === 1 ? slowFirst.promise : Promise.resolve([attempt({ id: 9, passed: 0, total: 5, status: 'error' })]),
    )
    await renderPage()
    await user.click(screen.getByRole('button', { name: /Palindrome check/ }))
    expect(await within(attemptsPanel()).findByText('0 of 5 tests')).toBeInTheDocument()

    slowFirst.resolve([attempt({ id: 1, passed: 2, total: 3 })]) // problem 1's list arrives late

    await new Promise((r) => setTimeout(r, 20))
    expect(within(attemptsPanel()).getByText('0 of 5 tests')).toBeInTheDocument()
    expect(within(attemptsPanel()).queryByText('2 of 3 tests')).not.toBeInTheDocument()
  })

  it('shows the loading note, not the old list, while the next problem loads its attempts', async () => {
    const user = userEvent.setup()
    const pendingSecond = deferred<SubmissionHistoryItem[]>()
    getCodingSubmissions.mockImplementation((id) =>
      id === 1 ? Promise.resolve([attempt({ id: 1, passed: 2, total: 3 })]) : pendingSecond.promise,
    )
    await renderPage()
    await within(attemptsPanel()).findByText('2 of 3 tests')

    await user.click(screen.getByRole('button', { name: /Palindrome check/ }))
    expect(await within(attemptsPanel()).findByText('Loading attempts…')).toBeInTheDocument()
    expect(within(attemptsPanel()).queryByText('2 of 3 tests')).not.toBeInTheDocument()
  })

  it('a failed list does not follow the student to the next problem', async () => {
    const user = userEvent.setup()
    getCodingSubmissions.mockImplementation((id) =>
      id === 1 ? Promise.reject(new Error('down')) : Promise.resolve([attempt({ id: 9, passed: 5, total: 5 })]),
    )
    await renderPage()
    expect(await within(attemptsPanel()).findByRole('alert')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Palindrome check/ }))
    expect(await within(attemptsPanel()).findByText('5 of 5 tests')).toBeInTheDocument()
    expect(within(attemptsPanel()).queryByRole('alert')).not.toBeInTheDocument()
  })

  it("ignores a slow failure for the problem the student has already left", async () => {
    const user = userEvent.setup()
    const slowFirst = deferred<SubmissionHistoryItem[]>()
    getCodingSubmissions.mockImplementation((id) =>
      id === 1 ? slowFirst.promise : Promise.resolve([attempt({ id: 9, passed: 5, total: 5 })]),
    )
    await renderPage()
    await user.click(screen.getByRole('button', { name: /Palindrome check/ }))
    expect(await within(attemptsPanel()).findByText('5 of 5 tests')).toBeInTheDocument()

    slowFirst.reject(new Error('down')) // problem 1's list fails late

    await new Promise((r) => setTimeout(r, 20))
    expect(within(attemptsPanel()).queryByRole('alert')).not.toBeInTheDocument()
    expect(within(attemptsPanel()).getByText('5 of 5 tests')).toBeInTheDocument()
  })

  it("does not let a run that finishes after switching problems replace the new problem's list", async () => {
    const user = userEvent.setup()
    const pendingRun = deferred<CodeSubmission>()
    submitCode.mockReturnValue(pendingRun.promise)
    getCodingSubmissions.mockImplementation(async (id) =>
      id === 1 ? [attempt({ id: 1, passed: 3, total: 3 })] : [attempt({ id: 9, passed: 0, total: 5, status: 'error' })],
    )
    await renderPage()
    await within(attemptsPanel()).findByText('3 of 3 tests')

    await user.click(runButton()) // running problem 1 ...
    await user.click(screen.getByRole('button', { name: /Palindrome check/ })) // ... then switch to problem 2
    expect(await within(attemptsPanel()).findByText('0 of 5 tests')).toBeInTheDocument()
    pendingRun.resolve(submission()) // problem 1's run finishes late

    await new Promise((r) => setTimeout(r, 20))
    expect(within(attemptsPanel()).getByText('0 of 5 tests')).toBeInTheDocument()
    expect(getCodingSubmissions).toHaveBeenCalledTimes(2) // one per problem, none for the abandoned run
  })
})
