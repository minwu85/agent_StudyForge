import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as agentApi from '../../services/agentApi'
import * as courseApi from '../../services/courseApi'
import type { AgentChatResponse } from '../../types/Agent'
import { Assistant } from './Assistant'

vi.mock('../../services/agentApi', () => ({ sendAgentMessage: vi.fn() }))
vi.mock('../../services/courseApi', () => ({ getCourses: vi.fn() }))

const sendAgentMessage = vi.mocked(agentApi.sendAgentMessage)
const getCourses = vi.mocked(courseApi.getCourses)

const steps = [
  { step_order: 1, kind: 'classify', name: 'classify_intent', ok: true, duration_ms: 1, detail: 'intent=study' },
  { step_order: 2, kind: 'route', name: 'study_agent', ok: true, duration_ms: 0, detail: 'routed to study_agent' },
  { step_order: 3, kind: 'tool', name: 'search_knowledge', ok: false, duration_ms: 12, detail: 'boom' },
]

const reply = (overrides: Partial<AgentChatResponse>): AgentChatResponse => ({
  run_id: 1,
  intent: 'study',
  agent: 'study_agent',
  status: 'ok',
  reply: 'Here is the answer.',
  data: {},
  steps,
  ...overrides,
})

const renderPage = () =>
  render(
    <MemoryRouter>
      <Assistant />
    </MemoryRouter>,
  )

const input = () => screen.getByPlaceholderText(/Quiz me with 5 hard questions/)

async function ask(user: ReturnType<typeof userEvent.setup>, text: string) {
  await screen.findByText('Intro to CS')
  await user.type(input(), text)
  await user.click(screen.getByRole('button', { name: 'Send' }))
}

beforeEach(() => {
  sendAgentMessage.mockReset()
  getCourses.mockReset().mockResolvedValue([{ id: 3, name: 'Intro to CS', description: null }])
})

afterEach(() => vi.restoreAllMocks())

describe('Assistant page', () => {
  it('sends the message with the course, shows the bubble, agent badge and reply, and clears the box', async () => {
    const user = userEvent.setup()
    sendAgentMessage.mockResolvedValue(reply({}))
    renderPage()

    await ask(user, 'Explain heaps')

    expect(sendAgentMessage).toHaveBeenCalledWith('Explain heaps', 3)
    expect(await screen.findByText('Here is the answer.')).toBeInTheDocument()
    expect(screen.getByText('Study Agent')).toBeInTheDocument()
    expect(screen.getAllByText('Explain heaps').length).toBeGreaterThan(0)
    expect(input()).toHaveValue('')
  })

  it('lets an example chip send a request straight away', async () => {
    const user = userEvent.setup()
    sendAgentMessage.mockResolvedValue(reply({ intent: 'tutor', agent: 'tutor_agent', data: { session_id: 9 } }))
    renderPage()
    await screen.findByText('Intro to CS')

    await user.click(screen.getByRole('button', { name: 'Teach me about hash tables' }))

    expect(sendAgentMessage).toHaveBeenCalledWith('Teach me about hash tables', 3)
    expect(await screen.findByRole('link', { name: 'Open the Tutor page' })).toHaveAttribute('href', '/tutor')
  })

  it('shows the sources for a study answer', async () => {
    const user = userEvent.setup()
    sendAgentMessage.mockResolvedValue(
      reply({ data: { sources: [{ document_filename: 'notes.pdf', page_number: 4, similarity: 0.812 }] } }),
    )
    renderPage()

    await ask(user, 'Explain heaps')

    expect(await screen.findByText(/notes\.pdf · page 4 · 81% match/)).toBeInTheDocument()
  })

  it('lists generated questions and links to Quiz Setup for a quiz request', async () => {
    const user = userEvent.setup()
    sendAgentMessage.mockResolvedValue(
      reply({ intent: 'quiz', agent: 'quiz_agent', data: { questions: ['A _____ stores data.', 'Hash _____.'] } }),
    )
    renderPage()

    await ask(user, 'Quiz me')

    expect(await screen.findByText('A _____ stores data.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Build a quiz with these questions' })).toHaveAttribute('href', '/quiz/setup')
    expect(screen.getByText('Quiz Agent')).toBeInTheDocument()
  })

  it('shows weak and strong topics and a practice link that encodes the topic', async () => {
    const user = userEvent.setup()
    sendAgentMessage.mockResolvedValue(
      reply({
        intent: 'progress',
        agent: 'memory_profile',
        data: {
          weak_topics: [{ topic: 'Data & Structures', accuracy_percentage: 54 }],
          strong_topics: [{ topic: 'Databases', accuracy_percentage: 90 }],
        },
      }),
    )
    renderPage()

    await ask(user, 'How am I doing?')

    expect(await screen.findByText('54%')).toBeInTheDocument()
    expect(screen.getByText('90%')).toBeInTheDocument()
    expect(screen.getByText('Learning memory')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Practice Data & Structures' })).toHaveAttribute(
      'href',
      '/quiz/setup?topic=Data%20%26%20Structures',
    )
  })

  it('shows a failed run in red and says which agent it was', async () => {
    const user = userEvent.setup()
    sendAgentMessage.mockResolvedValue(reply({ status: 'failed', intent: 'tutor', agent: 'tutor_agent', reply: "I couldn't complete that: no documents" }))
    renderPage()

    await ask(user, 'Teach me heaps')

    expect(await screen.findByText("I couldn't complete that: no documents")).toHaveClass('text-red-600')
    expect(screen.getByText('Tutor Agent')).toBeInTheDocument()
  })

  it('shows every step of the run, with failed steps in red', async () => {
    const user = userEvent.setup()
    sendAgentMessage.mockResolvedValue(reply({ run_id: 12 }))
    renderPage()

    await ask(user, 'Explain heaps')

    const log = (await screen.findByText(/How this was handled \(run #12\)/)).closest('details') as HTMLElement
    const items = within(log).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('classify · classify_intent · 1 ms')
    expect(items[2]).toHaveClass('text-red-600')
    expect(items[2]).toHaveTextContent('boom')
  })

  it('names the agent as "No agent" when nothing matched, and offers no extras', async () => {
    const user = userEvent.setup()
    sendAgentMessage.mockResolvedValue(reply({ intent: 'unknown', agent: 'none', reply: 'Try one of these.' }))
    renderPage()

    await ask(user, 'hello')

    expect(await screen.findByText('No agent')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('keeps the conversation and the typed text when the backend is down, with an inline alert', async () => {
    const user = userEvent.setup()
    sendAgentMessage.mockResolvedValueOnce(reply({ reply: 'First answer.' })).mockRejectedValueOnce(new Error('offline'))
    renderPage()
    await ask(user, 'Explain heaps')
    await screen.findByText('First answer.')

    await user.type(input(), 'And hash tables?')
    await user.click(screen.getByRole('button', { name: 'Send' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the assistant')
    expect(screen.getByText('First answer.')).toBeInTheDocument()
    expect(input()).toHaveValue('And hash tables?')
  })

  it('cannot send an empty or whitespace-only message', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Intro to CS')

    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    await user.type(input(), '   ')

    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    expect(sendAgentMessage).not.toHaveBeenCalled()
  })

  it('cannot send before a course has loaded, and says so if the courses cannot be loaded', async () => {
    getCourses.mockRejectedValue(new Error('offline'))
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load courses')
    expect(screen.getByRole('button', { name: 'Teach me about hash tables' })).toBeDisabled()
  })
})
