import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, type AxiosResponse } from 'axios'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as skillApi from '../../services/skillApi'
import { event, skills, topic } from '../../test/skillData'
import type { SkillsResponse } from '../../types/Skill'
import { Skills } from './Skills'

vi.mock('../../services/skillApi', () => ({
  getSkills: vi.fn(),
  setTopicLevel: vi.fn(),
  setOverallLevel: vi.fn(),
  skipPlacement: vi.fn(),
  markEventsSeen: vi.fn(),
}))
const getSkills = vi.mocked(skillApi.getSkills)
const setTopicLevel = vi.mocked(skillApi.setTopicLevel)
const setOverallLevel = vi.mocked(skillApi.setOverallLevel)
const skipPlacement = vi.mocked(skillApi.skipPlacement)

const refusal = (status: number, detail: string) =>
  new AxiosError('x', 'E', undefined, undefined, { status, data: { detail } } as AxiosResponse)

const renderPage = () =>
  render(
    <MemoryRouter>
      <Skills />
    </MemoryRouter>,
  )
const rowFor = async (name: string) =>
  (await screen.findByRole('heading', { level: 3, name })).closest('li') as HTMLElement

beforeEach(() => {
  getSkills.mockReset().mockResolvedValue(skills())
  setTopicLevel.mockReset().mockResolvedValue(topic('Databases', { level: 4 }))
  setOverallLevel.mockReset().mockResolvedValue({ level: 2, name: 'Developing', starting_level: 3, rated_topics: 2 })
  skipPlacement.mockReset().mockResolvedValue({ status: 'skipped', run_id: null })
})

describe('Skills page: loading', () => {
  it('has one level-1 heading and says it is loading', async () => {
    getSkills.mockReturnValue(new Promise(() => undefined))
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'My levels' })).toBeInTheDocument()
    expect(screen.getByText('Loading your levels…')).toBeInTheDocument()
  })

  it('says so when the levels could not be loaded, and tries again on request', async () => {
    getSkills.mockRejectedValueOnce(new Error('offline'))
    const user = userEvent.setup({ delay: null })
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your levels')
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await rowFor('Databases')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows each topic with its level, answers and progress', async () => {
    getSkills.mockResolvedValue(
      skills({
        topics: [
          topic('Databases', { level: 3, answers: 1, progress: 0.4, source: 'manual' }),
          topic('Networks', { level: 2, answers: 12, source: 'placement' }),
        ],
      }),
    )
    renderPage()
    const databases = await rowFor('Databases')
    expect(databases).toHaveTextContent('Competent')
    expect(databases).toHaveTextContent('1 answer, chosen by you')
    expect(within(await rowFor('Networks')).queryByText(/chosen by you/)).not.toBeInTheDocument()
    expect(
      within(databases).getByRole('progressbar', { name: 'Progress to the next level for Databases' }),
    ).toHaveAttribute('aria-valuenow', '40')
    expect(await rowFor('Networks')).toHaveTextContent('12 answers, from the placement quiz')
  })

  it("says where a practised topic's level comes from", async () => {
    renderPage()
    expect(await rowFor('Databases')).toHaveTextContent('12 answers, from your answers')
  })

  it('says a topic with no answers is not rated yet', async () => {
    getSkills.mockResolvedValue(skills({ topics: [topic('Databases', { rated: false, answers: 0, source: null })] }))
    renderPage()
    expect(await rowFor('Databases')).toHaveTextContent('Not rated yet')
  })

  it('has no progress bar at the top level', async () => {
    getSkills.mockResolvedValue(skills({ topics: [topic('Databases', { level: 5, progress: 1 })] }))
    renderPage()
    const row = await rowFor('Databases')
    expect(within(row).queryByRole('progressbar')).not.toBeInTheDocument()
    expect(row).toHaveTextContent('Top level reached.')
  })

  it('explains an empty bank and points to Documents', async () => {
    getSkills.mockResolvedValue(skills({ topics: [] }))
    renderPage()
    expect(await screen.findByText(/There are no topics yet/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Documents' })).toHaveAttribute('href', '/documents')
  })

  it('keeps the progress inside 0 to 100 even if the server sends something odd', async () => {
    getSkills.mockResolvedValue(
      skills({ topics: [topic('Databases', { progress: 1.7 }), topic('Networks', { progress: -0.2 })] }),
    )
    renderPage()
    expect(within(await rowFor('Databases')).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100')
    expect(within(await rowFor('Networks')).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
  })
})

describe('Skills page: choosing a level', () => {
  it('saves a topic level, then shows what the server now says', async () => {
    const user = userEvent.setup({ delay: null })
    renderPage()
    await rowFor('Databases')
    getSkills.mockResolvedValue(
      skills({ topics: [topic('Databases', { level: 4, source: 'manual' }), topic('Networks')] }),
    )
    await user.selectOptions(screen.getByLabelText('Level for Databases'), 'Advanced')
    expect(setTopicLevel).toHaveBeenCalledWith('Databases', 4)
    expect(await rowFor('Databases')).toHaveTextContent('chosen by you')
    expect(screen.getByLabelText('Level for Databases')).toHaveValue('4')
  })

  it("shows the server's reason when a topic level could not be saved, on that topic only", async () => {
    setTopicLevel.mockRejectedValue(refusal(404, 'Topic not found.'))
    const user = userEvent.setup({ delay: null })
    renderPage()
    await rowFor('Databases')
    await user.selectOptions(screen.getByLabelText('Level for Databases'), 'Expert')
    expect(within(await rowFor('Databases')).getByRole('alert')).toHaveTextContent('Topic not found.')
    expect(within(await rowFor('Networks')).queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Level for Databases')).toHaveValue('3') // nothing changed on screen
  })

  it('clears an old error when the next save works', async () => {
    setTopicLevel.mockRejectedValueOnce(refusal(500, 'Try later.'))
    const user = userEvent.setup({ delay: null })
    renderPage()
    await rowFor('Databases')
    await user.selectOptions(screen.getByLabelText('Level for Databases'), 'Expert')
    await screen.findByText('Try later.')
    await user.selectOptions(screen.getByLabelText('Level for Databases'), 'Advanced')
    await rowFor('Databases')
    expect(screen.queryByText('Try later.')).not.toBeInTheDocument()
  })

  it('allows one change at a time: every picker waits while one is saving', async () => {
    let finish: () => void = () => undefined
    setTopicLevel.mockReturnValue(new Promise((resolve) => (finish = () => resolve(topic('Databases', { level: 4 })))))
    const user = userEvent.setup({ delay: null })
    renderPage()
    await rowFor('Databases')
    await user.selectOptions(screen.getByLabelText('Level for Databases'), 'Advanced')
    expect(screen.getByLabelText('Level for Networks')).toBeDisabled()
    expect(screen.getByLabelText('Starting level')).toBeDisabled()
    finish()
    await vi.waitFor(() => expect(screen.getByLabelText('Level for Networks')).toBeEnabled())
  })

  it('sets the starting level and shows the overall level', async () => {
    getSkills.mockResolvedValue(
      skills({ overall: { level: 2, name: 'Developing', starting_level: null, rated_topics: 2 } }),
    )
    const user = userEvent.setup({ delay: null })
    renderPage()
    const overall = await screen.findByRole('region', { name: 'Your starting level' })
    expect(overall).toHaveTextContent('Developing')
    expect(screen.getByLabelText('Starting level')).toHaveValue('')
    await user.selectOptions(screen.getByLabelText('Starting level'), 'Competent')
    expect(setOverallLevel).toHaveBeenCalledWith(3)
  })

  it('says there is no overall level yet when nothing has been rated or chosen', async () => {
    getSkills.mockResolvedValue(skills({ overall: { level: null, name: null, starting_level: null, rated_topics: 0 } }))
    renderPage()
    expect(await screen.findByText('No level yet.')).toBeInTheDocument()
  })

  it('shows the starting-level error under the starting level', async () => {
    setOverallLevel.mockRejectedValue(refusal(422, 'Level must be 1 to 5.'))
    const user = userEvent.setup({ delay: null })
    renderPage()
    await rowFor('Databases')
    await user.selectOptions(screen.getByLabelText('Starting level'), 'Expert')
    expect(within(screen.getByRole('region', { name: 'Your starting level' })).getByRole('alert')).toHaveTextContent(
      'Level must be 1 to 5.',
    )
  })
})

describe('Skills page: a suggested lower level', () => {
  const suggesting = () =>
    skills({
      topics: [topic('Databases', { level: 3, suggested_level: 2, suggested_name: 'Developing' }), topic('Networks')],
    })

  it('says nothing changes unless the person says so', async () => {
    getSkills.mockResolvedValue(suggesting())
    renderPage()
    const row = await rowFor('Databases')
    expect(within(row).getByRole('status')).toHaveTextContent(
      'Your recent answers fit Developing better than Competent. Nothing changes unless you say so.',
    )
    expect(setTopicLevel).not.toHaveBeenCalled()
  })

  it('accepting moves the topic to the suggested level', async () => {
    getSkills.mockResolvedValue(suggesting())
    const user = userEvent.setup({ delay: null })
    renderPage()
    await rowFor('Databases')
    await user.click(screen.getByRole('button', { name: 'Move to Developing' }))
    expect(setTopicLevel).toHaveBeenCalledWith('Databases', 2)
  })

  it('keeping hides the notice without calling the server', async () => {
    getSkills.mockResolvedValue(suggesting())
    const user = userEvent.setup({ delay: null })
    renderPage()
    await rowFor('Databases')
    await user.click(screen.getByRole('button', { name: 'Keep Competent' }))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(setTopicLevel).not.toHaveBeenCalled()
  })

  it('shows no notice for a topic without a suggestion', async () => {
    renderPage()
    await rowFor('Databases')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})

describe('Skills page: the placement quiz card', () => {
  const card = async () => within(await screen.findByRole('region', { name: 'Placement quiz' }))

  it('offers to take it or skip it before anything is decided', async () => {
    renderPage()
    const placement = await card()
    expect(placement.getByRole('link', { name: 'Take the placement quiz' })).toHaveAttribute(
      'href',
      '/skills/placement',
    )
    expect(placement.getByRole('button', { name: 'Skip it' })).toBeInTheDocument()
  })

  it('skipping saves and refreshes the card', async () => {
    const user = userEvent.setup({ delay: null })
    renderPage()
    const placement = await card()
    getSkills.mockResolvedValue(skills({ placement: { status: 'skipped', run_id: null } }))
    await user.click(placement.getByRole('button', { name: 'Skip it' }))
    expect(skipPlacement).toHaveBeenCalledTimes(1)
    expect(await screen.findByText(/You chose to skip the placement quiz/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Skip it' })).not.toBeInTheDocument()
  })

  it('after skipping, it can still be taken', async () => {
    getSkills.mockResolvedValue(skills({ placement: { status: 'skipped', run_id: null } }))
    renderPage()
    const placement = await card()
    expect(placement.getByRole('link', { name: 'Take the placement quiz' })).toBeInTheDocument()
    expect(placement.queryByRole('button', { name: 'Skip it' })).not.toBeInTheDocument()
  })

  it('only a finished quiz says "Take it again"', async () => {
    getSkills.mockResolvedValue(skills({ placement: { status: 'skipped', run_id: null } }))
    renderPage()
    const placement = await card()
    expect(placement.queryByRole('link', { name: 'Take it again' })).not.toBeInTheDocument()
  })

  it('after finishing, it can be taken again', async () => {
    getSkills.mockResolvedValue(skills({ placement: { status: 'completed', run_id: null } }))
    renderPage()
    const placement = await card()
    expect(placement.getByRole('link', { name: 'Take it again' })).toBeInTheDocument()
    expect(placement.queryByRole('button', { name: 'Skip it' })).not.toBeInTheDocument()
  })

  it('a quiz in progress is continued, not restarted, and cannot be skipped', async () => {
    getSkills.mockResolvedValue(skills({ placement: { status: 'not_started', run_id: 5 } }))
    renderPage()
    const placement = await card()
    expect(placement.getByText('You have a placement quiz in progress.')).toBeInTheDocument()
    expect(placement.getByRole('link', { name: 'Continue the placement quiz' })).toBeInTheDocument()
    expect(placement.queryByRole('button', { name: 'Skip it' })).not.toBeInTheDocument()
  })

  it('shows the error when skipping fails', async () => {
    skipPlacement.mockRejectedValue(refusal(500, 'Nope.'))
    const user = userEvent.setup({ delay: null })
    renderPage()
    await user.click((await card()).getByRole('button', { name: 'Skip it' }))
    expect(within(screen.getByRole('region', { name: 'Placement quiz' })).getByRole('alert')).toHaveTextContent('Nope.')
  })
})

describe('Skills page: level-ups', () => {
  it('shows an unseen level-up on the page', async () => {
    getSkills.mockResolvedValue(skills({ events: [event(1, 'Databases', 3)] } as Partial<SkillsResponse>))
    renderPage()
    expect(await screen.findByRole('region', { name: 'Level up' })).toHaveTextContent('Databases: now Competent')
  })
})
