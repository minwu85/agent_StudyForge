import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as skillApi from '../../services/skillApi'
import { event } from '../../test/skillData'
import { LevelUpNotice } from './LevelUpNotice'

vi.mock('../../services/skillApi', () => ({ markEventsSeen: vi.fn() }))
const markEventsSeen = vi.mocked(skillApi.markEventsSeen)

beforeEach(() => {
  markEventsSeen.mockReset()
  markEventsSeen.mockResolvedValue({ marked: 1 })
})

describe('LevelUpNotice', () => {
  it('shows nothing when there is no level-up', () => {
    const { container } = render(<LevelUpNotice events={[]} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('says which topic moved up and to what', () => {
    render(<LevelUpNotice events={[event(1, 'Databases', 3)]} />)
    const notice = screen.getByRole('region', { name: 'Level up' })
    expect(notice).toHaveTextContent('You moved up a level')
    expect(notice).toHaveTextContent('Databases: now Competent')
  })

  it('lists a few and counts the rest', () => {
    const events = [1, 2, 3, 4, 5, 6].map((id) => event(id, `Topic ${id}`, 2))
    render(<LevelUpNotice events={events} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(5)
    expect(screen.getByText('Topic 4', { exact: false })).toBeInTheDocument()
    expect(screen.queryByText('Topic 5', { exact: false })).not.toBeInTheDocument()
    expect(screen.getByText('and 2 more')).toBeInTheDocument()
  })

  it('goes away after "Got it", once the server has been told', async () => {
    const user = userEvent.setup({ delay: null })
    render(<LevelUpNotice events={[event(1, 'Databases', 3)]} />)
    await user.click(screen.getByRole('button', { name: 'Got it' }))
    expect(markEventsSeen).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Level up' })).not.toBeInTheDocument())
  })

  it('stays, and says so, when the server could not be told', async () => {
    markEventsSeen.mockRejectedValue(new Error('offline'))
    const user = userEvent.setup({ delay: null })
    render(<LevelUpNotice events={[event(1, 'Databases', 3)]} />)
    await user.click(screen.getByRole('button', { name: 'Got it' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save that you have seen this')
    expect(screen.getByRole('region', { name: 'Level up' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Got it' })).toBeEnabled()
  })

  it('cannot be pressed twice while the server is being told', async () => {
    markEventsSeen.mockReturnValue(new Promise(() => undefined))
    const user = userEvent.setup({ delay: null })
    render(<LevelUpNotice events={[event(1, 'Databases', 3)]} />)
    await user.click(screen.getByRole('button', { name: 'Got it' }))
    expect(screen.getByRole('button', { name: 'Got it' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Got it' }))
    expect(markEventsSeen).toHaveBeenCalledTimes(1)
  })

  it('clears an earlier failure when it is tried again and works', async () => {
    markEventsSeen.mockRejectedValueOnce(new Error('offline'))
    const user = userEvent.setup({ delay: null })
    render(<LevelUpNotice events={[event(1, 'Databases', 3)]} />)
    await user.click(screen.getByRole('button', { name: 'Got it' }))
    await screen.findByRole('alert')
    await user.click(screen.getByRole('button', { name: 'Got it' }))
    expect(screen.queryByRole('region', { name: 'Level up' })).not.toBeInTheDocument()
  })
})

describe('LevelUpNotice: the celebration', () => {
  it('bursts once around the icon, as decoration nobody has to hear or click', () => {
    render(<LevelUpNotice events={[event(1, 'Databases', 3)]} />)

    const burst = screen.getByTestId('burst')

    expect(burst).toHaveAttribute('aria-hidden', 'true')
    expect(burst).toHaveClass('pointer-events-none')
    expect(burst.children).toHaveLength(12)
    expect(burst).toHaveTextContent('')
    const ends = [...burst.children].map((piece) => (piece as HTMLElement).style.getPropertyValue('--burst-x') + ' ' + (piece as HTMLElement).style.getPropertyValue('--burst-y'))
    expect(new Set(ends).size).toBe(12)
  })
})
