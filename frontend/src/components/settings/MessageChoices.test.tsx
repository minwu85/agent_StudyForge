import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as messageApi from '../../services/messageApi'
import { deferred } from '../../test/deferred'
import type { MessageSettings } from '../../types/Message'
import { MessageChoices } from './MessageChoices'

vi.mock('../../services/messageApi', () => ({ getMessageSettings: vi.fn(), setMessageWanted: vi.fn() }))
const getSettings = vi.mocked(messageApi.getMessageSettings)
const setWanted = vi.mocked(messageApi.setMessageWanted)

const ALL: MessageSettings = { goal: true, mistakes: true, level: true }
const box = (name: RegExp) => screen.getByRole('checkbox', { name })
const goal = () => box(/daily goal/)
const level = () => box(/move up a level/)

beforeEach(() => {
  getSettings.mockReset().mockResolvedValue({ ...ALL, mistakes: false })
  setWanted.mockReset().mockImplementation(async (kind, wanted) => ({ ...ALL, mistakes: false, [kind]: wanted }))
})

describe('MessageChoices', () => {
  it('shows what is switched on', async () => {
    render(<MessageChoices />)

    expect(await screen.findByRole('group', { name: 'Messages' })).toBeInTheDocument()
    await screen.findByRole('checkbox', { name: /daily goal/ })
    expect(goal()).toBeChecked()
    expect(box(/mistakes are waiting/)).not.toBeChecked()
    expect(level()).toBeChecked()
  })

  it('saves only the one that was changed, and keeps focus on it', async () => {
    const user = userEvent.setup()
    render(<MessageChoices />)
    await screen.findByRole('checkbox', { name: /daily goal/ })

    await user.click(goal())

    expect(setWanted).toHaveBeenCalledWith('goal', false)
    expect(goal()).not.toBeChecked()
    expect(goal()).toHaveFocus()
  })

  it('takes one change at a time, so answers cannot cross', async () => {
    const user = userEvent.setup()
    const answer = deferred<MessageSettings>()
    setWanted.mockReturnValueOnce(answer.promise)
    render(<MessageChoices />)
    await screen.findByRole('checkbox', { name: /daily goal/ })

    await user.click(goal())
    await user.click(level())
    expect(setWanted).toHaveBeenCalledTimes(1)
    expect(level()).toBeChecked()

    answer.resolve({ goal: false, mistakes: false, level: true })
    await vi.waitFor(async () => {
      await user.click(level())
      expect(setWanted).toHaveBeenCalledTimes(2)
    })
  })

  it('puts the tick back and says so when it cannot be saved', async () => {
    const user = userEvent.setup()
    setWanted.mockRejectedValue(new Error('offline'))
    render(<MessageChoices />)
    await screen.findByRole('checkbox', { name: /daily goal/ })

    await user.click(goal())

    expect(await screen.findByRole('alert')).toHaveTextContent('Nothing was changed')
    expect(goal()).toBeChecked()
  })

  it('says when the choices cannot be loaded', async () => {
    getSettings.mockRejectedValue(new Error('offline'))
    render(<MessageChoices />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your message choices.')
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })
})
