import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, type AxiosResponse } from 'axios'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as skillApi from '../../services/skillApi'
import { skills, topic } from '../../test/skillData'
import type { SkillsResponse } from '../../types/Skill'
import { LevelPrompt } from './LevelPrompt'

vi.mock('../../services/skillApi', () => ({ setOverallLevel: vi.fn(), skipPlacement: vi.fn() }))
const setOverallLevel = vi.mocked(skillApi.setOverallLevel)
const skipPlacement = vi.mocked(skillApi.skipPlacement)
const onDone = vi.fn()

const renderPrompt = (data: SkillsResponse = skills()) =>
  render(
    <MemoryRouter>
      <LevelPrompt skills={data} onDone={onDone} />
    </MemoryRouter>,
  )

beforeEach(() => {
  onDone.mockReset()
  setOverallLevel.mockReset().mockResolvedValue({ level: 3, name: 'Competent', starting_level: 3, rated_topics: 0 })
  skipPlacement.mockReset().mockResolvedValue({ status: 'skipped', run_id: null })
})

describe('LevelPrompt: when it appears', () => {
  it('asks a new person where to start', () => {
    renderPrompt()
    expect(screen.getByRole('region', { name: 'Choose your starting level' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Take the placement quiz' })).toHaveAttribute('href', '/skills/placement')
  })

  it.each([
    ['the placement quiz was skipped', skills({ placement: { status: 'skipped', run_id: null } })],
    ['the placement quiz was finished', skills({ placement: { status: 'completed', run_id: null } })],
    [
      'a starting level was chosen',
      skills({ overall: { level: 3, name: 'Competent', starting_level: 3, rated_topics: 0 } }),
    ],
    ['there is nothing to be tested on', skills({ topics: [] })],
  ])('stays away when %s', (_why, data) => {
    const { container } = renderPrompt(data)
    expect(container).toBeEmptyDOMElement()
  })

  it('offers to carry on with a quiz that was started', () => {
    renderPrompt(skills({ placement: { status: 'not_started', run_id: 9 } }))
    expect(screen.getByRole('link', { name: 'Continue the placement quiz' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Take the placement quiz' })).not.toBeInTheDocument()
  })

  it('still shows when some topics already have answers', () => {
    renderPrompt(skills({ topics: [topic('Databases')] }))
    expect(screen.getByRole('region', { name: 'Choose your starting level' })).toBeInTheDocument()
  })
})

describe('LevelPrompt: the three choices', () => {
  it('"Skip for now" is remembered on the server, then the prompt goes and the page is told', async () => {
    const user = userEvent.setup({ delay: null })
    renderPrompt()
    await user.click(screen.getByRole('button', { name: 'Skip for now' }))
    expect(skipPlacement).toHaveBeenCalledTimes(1)
    expect(setOverallLevel).not.toHaveBeenCalled()
    expect(onDone).toHaveBeenCalledTimes(1)
    // The redraw follows the save a moment later, so wait for it.
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Choose your starting level' })).not.toBeInTheDocument())
  })

  it('choosing a level saves it first, then stops the question coming back', async () => {
    const user = userEvent.setup({ delay: null })
    const order: string[] = []
    setOverallLevel.mockImplementation(async () => {
      order.push('level')
      return { level: 4, name: 'Advanced', starting_level: 4, rated_topics: 0 }
    })
    skipPlacement.mockImplementation(async () => {
      order.push('skip')
      return { status: 'skipped', run_id: null }
    })
    renderPrompt()
    await user.selectOptions(screen.getByLabelText('Or choose a level'), 'Advanced')
    expect(setOverallLevel).toHaveBeenCalledWith(4)
    expect(order).toEqual(['level', 'skip'])
    expect(onDone).toHaveBeenCalledTimes(1)
    // The redraw follows the save a moment later, so wait for it.
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Choose your starting level' })).not.toBeInTheDocument())
  })

  it('lists the five levels to choose from', () => {
    renderPrompt()
    const options = screen.getAllByRole('option').map((o) => o.textContent)
    expect(options).toEqual(['Choose a level', 'Beginner', 'Developing', 'Competent', 'Advanced', 'Expert'])
  })

  it('waits while a choice is being saved: nothing else can be pressed', async () => {
    skipPlacement.mockReturnValue(new Promise(() => undefined))
    const user = userEvent.setup({ delay: null })
    renderPrompt()
    await user.click(screen.getByRole('button', { name: 'Skip for now' }))
    expect(screen.getByRole('button', { name: 'Skip for now' })).toBeDisabled()
    expect(screen.getByLabelText('Or choose a level')).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Skip for now' }))
    expect(skipPlacement).toHaveBeenCalledTimes(1)
  })

  it("keeps the prompt and shows the server's reason when saving fails", async () => {
    skipPlacement.mockRejectedValue(
      new AxiosError('x', 'E', undefined, undefined, {
        status: 500,
        data: { detail: 'Disk is full.' },
      } as AxiosResponse),
    )
    const user = userEvent.setup({ delay: null })
    renderPrompt()
    await user.click(screen.getByRole('button', { name: 'Skip for now' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Disk is full.')
    expect(onDone).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Skip for now' })).toBeEnabled()
  })

  it('does not stop the question when the level could not be saved', async () => {
    setOverallLevel.mockRejectedValue(new Error('offline'))
    const user = userEvent.setup({ delay: null })
    renderPrompt()
    await user.selectOptions(screen.getByLabelText('Or choose a level'), 'Expert')
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save that. Try again.')
    expect(skipPlacement).not.toHaveBeenCalled()
    expect(onDone).not.toHaveBeenCalled()
  })
})
