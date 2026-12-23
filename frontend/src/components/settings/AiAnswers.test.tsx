import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getAiStatus, setAiEnabled } from '../../services/aiApi'
import type { AiStatus } from '../../types/Ai'
import { AiAnswers } from './AiAnswers'

vi.mock('../../services/aiApi', () => ({ getAiStatus: vi.fn(), setAiEnabled: vi.fn() }))
const load = vi.mocked(getAiStatus)
const save = vi.mocked(setAiEnabled)

const status = (changes: Partial<AiStatus> = {}): AiStatus => ({
  available: true,
  enabled: false,
  provider: 'Anthropic',
  model: 'claude-opus-5-6',
  daily_limit: 50,
  used_today: 3,
  ...changes,
})

const toggle = () => screen.getByRole('checkbox', { name: 'Use AI for my answers and practice questions' })
const card = () => screen.getByRole('region', { name: 'AI answers' })

beforeEach(() => {
  load.mockReset()
  save.mockReset()
})

describe('AiAnswers', () => {
  it('says it is checking until the answer comes', () => {
    load.mockReturnValue(new Promise(() => {}))
    render(<AiAnswers />)

    expect(card()).toHaveTextContent('Checking…')
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('warns what leaves the machine, to whom and who pays, before it is switched on', async () => {
    load.mockResolvedValue(status())
    render(<AiAnswers />)

    expect(await screen.findByRole('checkbox')).not.toBeChecked()
    expect(card()).toHaveTextContent('passages from your documents and your skill level are sent to Anthropic')
    expect(card()).toHaveTextContent('answers, tutor explanations and practice questions')
    expect(card()).toHaveTextContent('model claude-opus-5-6')
    expect(card()).toHaveTextContent('billed to the server owner')
    expect(card()).toHaveTextContent('3 of 50 used today')
    expect(card()).not.toHaveTextContent('Checking')
    expect(save).not.toHaveBeenCalled()
  })

  it('offers no switch where the server has no model, and says nothing is sent', async () => {
    load.mockResolvedValue(status({ available: false, model: null }))
    render(<AiAnswers />)

    expect(await screen.findByText(/Not set up on this server/)).toHaveTextContent('nothing is sent anywhere')
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(card()).not.toHaveTextContent('used today')
    expect(card()).not.toHaveTextContent('still on for your account')
  })

  it('still lets someone switch off what they switched on before the model was removed', async () => {
    const user = userEvent.setup()
    load.mockResolvedValue(status({ available: false, enabled: true, model: null }))
    save.mockResolvedValue(status({ available: false, enabled: false, model: null }))
    render(<AiAnswers />)

    expect(await screen.findByRole('checkbox')).toBeChecked()
    expect(card()).toHaveTextContent('still on for your account')
    await user.click(toggle())

    expect(save).toHaveBeenCalledWith(false)
    await waitFor(() => expect(screen.queryByRole('checkbox')).not.toBeInTheDocument())
  })

  it('saves the switch, holds it while saving, and then shows what the server says', async () => {
    const user = userEvent.setup()
    let finish: (value: AiStatus) => void = () => {}
    load.mockResolvedValue(status())
    save.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    render(<AiAnswers />)

    await user.click(await screen.findByRole('checkbox'))

    expect(save).toHaveBeenCalledWith(true)
    expect(toggle()).toBeDisabled()
    expect(toggle()).not.toBeChecked() // not shown as on until the server has it

    finish(status({ enabled: true, used_today: 4 }))
    await waitFor(() => expect(toggle()).toBeChecked())
    expect(toggle()).toBeEnabled()
    expect(card()).toHaveTextContent('4 of 50 used today')
  })

  it('keeps the old setting and says why when saving fails, and clears that on the next try', async () => {
    const user = userEvent.setup()
    load.mockResolvedValue(status())
    save.mockRejectedValueOnce({ isAxiosError: true, response: { status: 409, data: { detail: 'AI answers are not set up on this server.' } } })
    save.mockResolvedValueOnce(status({ enabled: true }))
    render(<AiAnswers />)

    await user.click(await screen.findByRole('checkbox'))
    expect(await screen.findByRole('alert')).toHaveTextContent('AI answers are not set up on this server.')
    expect(toggle()).not.toBeChecked()
    expect(toggle()).toBeEnabled()

    await user.click(toggle())
    await waitFor(() => expect(toggle()).toBeChecked())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says so when the status cannot be read', async () => {
    load.mockRejectedValue(new Error('offline'))
    render(<AiAnswers />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not check AI answers. Is the backend running?')
    expect(card()).not.toHaveTextContent('Checking')
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })
})
