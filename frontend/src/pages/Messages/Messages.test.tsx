import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as messageApi from '../../services/messageApi'
import { deferred } from '../../test/deferred'
import type { Message, MessageList } from '../../types/Message'
import { Messages } from './Messages'

vi.mock('../../services/messageApi', () => ({ getMessages: vi.fn(), markMessageRead: vi.fn(), markAllRead: vi.fn() }))
const getMessages = vi.mocked(messageApi.getMessages)
const markMessageRead = vi.mocked(messageApi.markMessageRead)
const markAllRead = vi.mocked(messageApi.markAllRead)

const message = (id: number, overrides: Partial<Message> = {}): Message => ({
  id,
  kind: 'mistakes',
  title: `Message ${id}`,
  body: `Body ${id}`,
  link: '/mistakes',
  created_at: '2026-12-25T03:00:00+00:00',
  read: false,
  ...overrides,
})

const two: MessageList = {
  unread: 2,
  items: [
    message(8, { kind: 'level', title: 'Level up: Databases', body: 'You are now Developing.', link: '/skills' }),
    message(7, { kind: 'goal', title: 'Daily goal reached', link: '/' }),
    message(6, { title: 'Mistakes waiting', read: true }),
  ],
}

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/messages']}>
      <Routes>
        <Route path="/messages" element={<Messages />} />
        <Route path="/skills" element={<p>the levels page</p>} />
        <Route path="/mistakes" element={<p>the mistakes page</p>} />
      </Routes>
    </MemoryRouter>,
  )

const items = () => screen.getAllByRole('listitem')
const item = (title: string) => screen.getByRole('heading', { name: new RegExp(`^${title}`) }).closest('li') as HTMLElement
const markButton = (title: string) => screen.getByRole('button', { name: `Mark as read: ${title}` })
const count = () => screen.getByRole('status')

beforeEach(() => {
  getMessages.mockReset().mockResolvedValue(two)
  markMessageRead.mockReset().mockResolvedValue(1)
  markAllRead.mockReset().mockResolvedValue(0)
})

describe('Messages: the list', () => {
  it('says it is loading, then lists them newest first with the unread ones marked in words', async () => {
    renderPage()
    expect(screen.getByRole('status', { name: 'Loading your messages' })).toBeInTheDocument()

    expect(await screen.findByText('2 unread')).toBeInTheDocument()
    expect(items().map((li) => within(li).getByRole('heading').textContent)).toEqual([
      'Level up: DatabasesNew',
      'Daily goal reachedNew',
      'Mistakes waiting',
    ])
    expect(within(item('Level up')).getByText('You are now Developing.')).toBeInTheDocument()
    expect(within(item('Level up')).getByRole('link', { name: 'See my levels' })).toHaveAttribute('href', '/skills')
    expect(within(item('Daily goal')).getByRole('link', { name: 'Go to Home' })).toHaveAttribute('href', '/')
    expect(within(item('Mistakes')).queryByRole('button')).not.toBeInTheDocument()
    expect(item('Mistakes').querySelector('time')).toHaveAttribute('datetime', '2026-12-25T03:00:00+00:00')
  })

  it('says how messages come about when there are none', async () => {
    getMessages.mockResolvedValue({ unread: 0, items: [] })
    renderPage()

    expect(await screen.findByText(/No messages yet/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mark all as read' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Choose which you get' })).toHaveAttribute('href', '/settings')
  })

  it('offers to try again when they cannot be loaded', async () => {
    const user = userEvent.setup()
    getMessages.mockRejectedValueOnce(new Error('offline'))
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your messages.')

    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('2 unread')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('asks again when the window gets focus, so it cannot disagree with the bell', async () => {
    renderPage()
    await screen.findByText('2 unread')
    getMessages.mockResolvedValue({ unread: 3, items: [message(9), ...two.items] })

    fireEvent.focus(window)

    expect(await screen.findByText('3 unread')).toBeInTheDocument()
    expect(items()).toHaveLength(4)
  })
})

describe('Messages: marking as read', () => {
  it('marks one, keeps the others, and moves focus to its link as the button goes', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('2 unread')

    await user.click(markButton('Daily goal reached'))

    expect(await screen.findByText('1 unread')).toBeInTheDocument()
    expect(markMessageRead).toHaveBeenCalledWith(7)
    expect(screen.queryByRole('button', { name: 'Mark as read: Daily goal reached' })).not.toBeInTheDocument()
    expect(markButton('Level up: Databases')).toBeInTheDocument()
    expect(within(item('Daily goal')).getByRole('link')).toHaveFocus()
  })

  it('leaves focus alone for someone who has already moved on', async () => {
    const user = userEvent.setup()
    const answer = deferred<number>()
    markMessageRead.mockReturnValue(answer.promise)
    renderPage()
    await screen.findByText('2 unread')

    await user.click(markButton('Daily goal reached'))
    const elsewhere = screen.getByRole('link', { name: 'Choose which you get' })
    elsewhere.focus()
    answer.resolve(1)

    await screen.findByText('1 unread')
    expect(elsewhere).toHaveFocus()
  })

  it('sends one request for a double click', async () => {
    const user = userEvent.setup()
    markMessageRead.mockReturnValue(deferred<number>().promise)
    renderPage()
    await screen.findByText('2 unread')

    await user.dblClick(markButton('Daily goal reached'))

    expect(markMessageRead).toHaveBeenCalledTimes(1)
  })

  it('stays unread and says so when it cannot be saved, and can be tried again', async () => {
    const user = userEvent.setup()
    markMessageRead.mockRejectedValueOnce(new Error('offline'))
    renderPage()
    await screen.findByText('2 unread')

    await user.click(markButton('Daily goal reached'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not mark that as read.')
    expect(screen.getByText('2 unread')).toBeInTheDocument()

    await user.click(markButton('Daily goal reached'))
    expect(await screen.findByText('1 unread')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('marks all up to the newest one shown, and no further', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('2 unread')

    await user.click(screen.getByRole('button', { name: 'Mark all as read' }))

    await waitFor(() => expect(count()).toHaveTextContent('All read'))
    expect(markAllRead).toHaveBeenCalledWith(8)
    expect(screen.queryByRole('button', { name: /Mark/ })).not.toBeInTheDocument()
    expect(count()).toHaveFocus()
  })

  it('marks a message as read when it is opened, and goes there', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('2 unread')

    await user.click(screen.getByRole('link', { name: 'See my levels' }))

    expect(screen.getByText('the levels page')).toBeInTheDocument()
    expect(markMessageRead).toHaveBeenCalledWith(8)
  })

  it('does not save again for a message that is already read', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('2 unread')

    await user.click(within(item('Mistakes')).getByRole('link'))

    expect(screen.getByText('the mistakes page')).toBeInTheDocument()
    expect(markMessageRead).not.toHaveBeenCalled()
  })

  it('does not let a list asked for earlier bring a read message back as unread', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('2 unread')
    const stale = deferred<MessageList>()
    getMessages.mockReturnValue(stale.promise)
    fireEvent.focus(window)

    await user.click(markButton('Daily goal reached'))
    await screen.findByText('1 unread')
    stale.resolve(two)
    await stale.promise

    await waitFor(() => expect(screen.getByText('1 unread')).toBeInTheDocument())
    expect(screen.queryByRole('button', { name: 'Mark as read: Daily goal reached' })).not.toBeInTheDocument()
  })
})
