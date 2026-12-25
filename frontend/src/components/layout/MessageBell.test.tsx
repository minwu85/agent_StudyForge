import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../../auth/AuthProvider'
import { announceMessagesChanged } from '../../lib/messagesChanged'
import * as messageApi from '../../services/messageApi'
import { deferred } from '../../test/deferred'
import { Layout } from './Layout'

vi.mock('../../services/authApi', () => ({ getMe: vi.fn(async () => Promise.reject(new Error('401'))) }))
vi.mock('../../services/messageApi', () => ({ getUnreadCount: vi.fn() }))
const getUnreadCount = vi.mocked(messageApi.getUnreadCount)

const renderShell = () =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <AuthProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Link to="/history">go on</Link>} />
            <Route path="*" element={<p>another page</p>} />
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )

/** The header's bells (one for wide screens, one for phones); the sidebar's "Messages" link is not one of them. */
const bells = () =>
  screen.getAllByRole('link', { name: /^Messages(, \d+ unread)?$/ }).filter((link) => !link.closest('aside'))
const names = () => bells().map((bell) => bell.getAttribute('aria-label'))
const both = (name: string) => [name, name]

beforeEach(() => {
  getUnreadCount.mockReset().mockResolvedValue(3)
})

describe('the bell', () => {
  it('is a link to the messages, with the count in its name and on a badge hidden from screen readers', async () => {
    renderShell()

    await waitFor(() => expect(names()).toEqual(both('Messages, 3 unread')))
    for (const bell of bells()) {
      expect(bell).toHaveAttribute('href', '/messages')
      expect(bell.querySelector('span[aria-hidden="true"]')).toHaveTextContent('3')
    }
    expect(getUnreadCount).toHaveBeenCalledTimes(1) // one question for both bells
  })

  it('has no badge and no number when nothing is unread', async () => {
    getUnreadCount.mockResolvedValue(0)
    renderShell()
    await waitFor(() => expect(getUnreadCount).toHaveBeenCalled())

    expect(names()).toEqual(both('Messages'))
    expect(bells()[0].querySelector('span')).toBeNull()
  })

  it('shows 9+ for more than nine, but says the real number', async () => {
    getUnreadCount.mockResolvedValue(12)
    renderShell()

    await waitFor(() => expect(names()).toEqual(both('Messages, 12 unread')))
    expect(bells()[0]).toHaveTextContent('9+')
  })

  it.each([
    ['a new page is opened', async () => userEvent.setup().click(screen.getByRole('link', { name: 'go on' }))],
    ['the window gets focus', async () => void fireEvent.focus(window)],
    ['something announces a change', async () => act(() => announceMessagesChanged())],
  ])('asks again when %s', async (_when, happen) => {
    renderShell()
    await waitFor(() => expect(names()).toEqual(both('Messages, 3 unread')))
    getUnreadCount.mockResolvedValue(1)

    await happen()

    await waitFor(() => expect(names()).toEqual(both('Messages, 1 unread')))
  })

  it('ignores an older answer that arrives after a newer one', async () => {
    const slow = deferred<number>()
    getUnreadCount.mockReturnValueOnce(slow.promise).mockResolvedValue(0)
    renderShell()

    act(() => announceMessagesChanged())
    await waitFor(() => expect(getUnreadCount).toHaveBeenCalledTimes(2))
    await act(async () => {
      slow.resolve(5)
      await slow.promise
    })

    expect(names()).toEqual(both('Messages'))
  })

  it('keeps the last count when asking fails', async () => {
    renderShell()
    await waitFor(() => expect(names()).toEqual(both('Messages, 3 unread')))
    getUnreadCount.mockRejectedValue(new Error('offline'))

    await act(async () => announceMessagesChanged())

    expect(names()).toEqual(both('Messages, 3 unread'))
  })
})
