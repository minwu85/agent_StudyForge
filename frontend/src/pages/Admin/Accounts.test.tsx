import { act, render, screen, waitFor, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, type AxiosResponse } from 'axios'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../../auth/AuthProvider'
import * as adminApi from '../../services/adminApi'
import * as authApi from '../../services/authApi'
import type { AdminUser, AdminUserList } from '../../types/Admin'
import type { User } from '../../types/Auth'
import { Accounts } from './Accounts'

vi.mock('../../services/adminApi', () => ({ listAccounts: vi.fn(), changeAccount: vi.fn() }))
vi.mock('../../services/authApi', () => ({ getMe: vi.fn() }))
const listAccounts = vi.mocked(adminApi.listAccounts)
const changeAccount = vi.mocked(adminApi.changeAccount)
const getMe = vi.mocked(authApi.getMe)

const OLGA: User = {
  id: 1,
  email: 'olga@example.com',
  display_name: 'Olga',
  role: 'admin',
  avatar_colour: 'leaf',
  created_at: '2026-12-01T00:00:00',
}
const account = (id: number, overrides: Partial<AdminUser> = {}): AdminUser => ({
  id,
  email: `user${id}@example.com`,
  display_name: `User ${id}`,
  role: 'user',
  is_active: true,
  created_at: '2026-12-02T09:00:00Z',
  last_login_at: '2026-12-10T09:00:00Z',
  ...overrides,
})
const olga = account(1, { email: 'olga@example.com', display_name: 'Olga', role: 'admin' })
const list = (items: AdminUser[], total = items.length): AdminUserList => ({ total, items })
const refusal = (status: number, detail: string) =>
  new AxiosError('x', 'E', undefined, undefined, { status, data: { detail } } as AxiosResponse)

const renderPage = () =>
  render(
    <MemoryRouter>
      <AuthProvider>
        <Accounts />
      </AuthProvider>
    </MemoryRouter>,
  )
const rows = async () => screen.findAllByRole('listitem')

beforeEach(() => {
  listAccounts
    .mockReset()
    .mockResolvedValue(list([olga, account(2, { display_name: 'Ana', email: 'ana@example.com' })]))
  changeAccount.mockReset().mockResolvedValue(account(2))
  getMe.mockReset().mockResolvedValue(OLGA)
})

describe('who may open the page', () => {
  it('tells a member that only an owner can manage accounts, and asks the server for nothing', async () => {
    getMe.mockResolvedValue({ ...OLGA, role: 'user' })
    renderPage()
    expect(await screen.findByText('Only an owner can manage accounts.')).toBeInTheDocument()
    expect(listAccounts).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { level: 1, name: 'Accounts' })).toBeInTheDocument()
  })
})

describe('the list', () => {
  it('shows each account with its role, status, dates and who you are', async () => {
    listAccounts.mockResolvedValue(
      list([
        olga,
        account(2, { display_name: 'Ana', email: 'ana@example.com', is_active: false, last_login_at: null }),
      ]),
    )
    renderPage()
    const [mine, hers] = await rows()

    expect(mine).toHaveTextContent('Olga')
    expect(mine).toHaveTextContent('olga@example.com')
    expect(mine).toHaveTextContent('You')
    expect(mine).toHaveTextContent('Owner')
    expect(mine).toHaveTextContent('Last signed in')
    expect(hers).toHaveTextContent('Ana')
    expect(hers).toHaveTextContent('Member')
    expect(hers).toHaveTextContent('Off')
    expect(hers).toHaveTextContent('Never signed in')
    expect(hers).not.toHaveTextContent('You')
    expect(screen.getByText('Showing 2 of 2')).toBeInTheDocument()
  })

  it('asks for the first page of fifty', async () => {
    renderPage()
    await rows()
    expect(listAccounts).toHaveBeenCalledWith(50, 0)
  })

  it('says it cannot show anyone’s quizzes or documents', async () => {
    renderPage()
    await rows()
    expect(screen.getByText(/cannot see anyone’s quizzes or documents/)).toBeInTheDocument()
  })

  it('shows an alert and no list when the first load fails, and says nothing false about the count', async () => {
    listAccounts.mockRejectedValue(new Error('offline'))
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the accounts. Try again.')
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
  })

  it('adds the next page when asked, without repeating anyone, and hides the button at the end', async () => {
    const user = userEvent.setup()
    listAccounts.mockResolvedValueOnce(list([olga, account(2)], 4))
    renderPage()
    await rows()
    listAccounts.mockResolvedValueOnce(list([account(2), account(3), account(4)], 4)) // 2 is repeated: someone joined meanwhile
    await user.click(screen.getByRole('button', { name: 'Load more' }))

    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(4))
    expect(listAccounts).toHaveBeenLastCalledWith(50, 2)
    expect(screen.queryByRole('button', { name: /Load more/ })).not.toBeInTheDocument()
  })

  it('keeps the list and shows an alert when loading more fails, and a retry works', async () => {
    const user = userEvent.setup()
    listAccounts.mockResolvedValueOnce(list([olga, account(2)], 3))
    renderPage()
    await rows()
    listAccounts.mockRejectedValueOnce(new Error('offline'))
    await user.click(screen.getByRole('button', { name: 'Load more' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load more accounts')
    expect(screen.getAllByRole('listitem')).toHaveLength(2)

    listAccounts.mockResolvedValueOnce(list([account(3)], 3))
    await user.click(screen.getByRole('button', { name: 'Load more' }))
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(3))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('buttons', () => {
  it('names each button after the person, and offers only what makes sense for the account', async () => {
    listAccounts.mockResolvedValue(
      list([olga, account(2, { display_name: 'Ana' }), account(3, { display_name: 'Ben', is_active: false })]),
    )
    renderPage()
    await rows()
    expect(screen.getByRole('button', { name: 'Make Olga a member' })).toBeInTheDocument() // an owner: demote, not promote
    expect(screen.queryByRole('button', { name: 'Make Olga an owner' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Make Ana an owner' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Turn off Ana' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Turn on Ben' })).toBeInTheDocument() // an off account: turn on, not off
    expect(screen.queryByRole('button', { name: 'Turn off Ben' })).not.toBeInTheDocument()
  })
})

describe('changing an account', () => {
  it('makes someone an owner at once, says so, and fetches the list again', async () => {
    const user = userEvent.setup()
    renderPage()
    await rows()
    await user.click(screen.getByRole('button', { name: 'Make Ana an owner' }))

    expect(changeAccount).toHaveBeenCalledExactlyOnceWith(2, { role: 'admin' })
    expect(await screen.findByRole('status')).toHaveTextContent('Ana is now an owner.')
    await waitFor(() => expect(listAccounts).toHaveBeenCalledTimes(2))
    expect(getMe).toHaveBeenCalledOnce() // somebody else's account: no need to ask who you are again
  })

  it('turns an account on at once, with no question', async () => {
    const user = userEvent.setup()
    listAccounts.mockResolvedValue(list([olga, account(3, { display_name: 'Ben', is_active: false })]))
    renderPage()
    await rows()
    await user.click(screen.getByRole('button', { name: 'Turn on Ben' }))
    expect(changeAccount).toHaveBeenCalledWith(3, { is_active: true })
    expect(await screen.findByRole('status')).toHaveTextContent('Ben was turned on.')
  })

  it('asks before turning someone off, in words that say what happens, and Cancel does nothing', async () => {
    const user = userEvent.setup()
    renderPage()
    const hers = (await rows())[1]
    await user.click(within(hers).getByRole('button', { name: 'Turn off Ana' }))

    expect(within(hers).getByRole('alertdialog', { name: 'Turn off Ana?' })).toHaveTextContent(
      'They will be signed out everywhere and cannot sign in until you turn the account back on.',
    )
    expect(changeAccount).not.toHaveBeenCalled()
    await user.click(within(hers).getByRole('button', { name: 'Cancel' }))
    expect(within(hers).queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(changeAccount).not.toHaveBeenCalled()

    await user.click(within(hers).getByRole('button', { name: 'Turn off Ana' }))
    await user.click(within(hers).getByRole('button', { name: 'Yes, turn off' }))
    expect(changeAccount).toHaveBeenCalledExactlyOnceWith(2, { is_active: false })
    expect(await screen.findByRole('status')).toHaveTextContent('Ana was turned off and signed out.')
  })

  it('asks before taking the owner role away', async () => {
    const user = userEvent.setup()
    listAccounts.mockResolvedValue(list([olga, account(2, { display_name: 'Sam', role: 'admin' })]))
    renderPage()
    const sam = (await rows())[1]
    await user.click(within(sam).getByRole('button', { name: 'Make Sam a member' }))
    expect(within(sam).getByRole('alertdialog')).toHaveTextContent(
      'Make Sam a member? They will lose access to this page.',
    )
    expect(changeAccount).not.toHaveBeenCalled()
    await user.click(within(sam).getByRole('button', { name: 'Yes, make member' }))
    expect(changeAccount).toHaveBeenCalledExactlyOnceWith(2, { role: 'user' })
    expect(await screen.findByRole('status')).toHaveTextContent('Sam is now a member.')
  })

  it('says what you lose when the question is about your own account', async () => {
    const user = userEvent.setup()
    renderPage()
    const mine = (await rows())[0]

    await user.click(within(mine).getByRole('button', { name: 'Turn off Olga' }))
    expect(within(mine).getByRole('alertdialog')).toHaveTextContent('You will be signed out')
    await user.click(within(mine).getByRole('button', { name: 'Cancel' }))
    await user.click(within(mine).getByRole('button', { name: 'Make Olga a member' }))
    expect(within(mine).getByRole('alertdialog')).toHaveTextContent('You will lose owner access')
  })

  it('asks the server who you are again after you change your own account, and drops the page if you lost the role', async () => {
    const user = userEvent.setup()
    changeAccount.mockResolvedValue(account(1, { role: 'user' }))
    renderPage()
    const mine = (await rows())[0]
    await user.click(within(mine).getByRole('button', { name: 'Make Olga a member' }))
    getMe.mockResolvedValue({ ...OLGA, role: 'user' })
    await user.click(within(mine).getByRole('button', { name: 'Yes, make member' }))

    expect(await screen.findByText('Only an owner can manage accounts.')).toBeInTheDocument()
    expect(getMe).toHaveBeenCalledTimes(2)
    expect(listAccounts).toHaveBeenCalledTimes(1) // the list is not fetched again for a person who just lost the page
  })

  it('shows the server’s own words when it refuses, keeps the list, and lets you try again', async () => {
    const user = userEvent.setup()
    changeAccount.mockRejectedValueOnce(refusal(409, 'There must always be at least one active owner.'))
    renderPage()
    const mine = (await rows())[0]
    await user.click(within(mine).getByRole('button', { name: 'Make Olga a member' }))
    await user.click(within(mine).getByRole('button', { name: 'Yes, make member' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('There must always be at least one active owner.')
    expect(screen.queryByRole('status')).not.toBeInTheDocument() // no success message
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(listAccounts).toHaveBeenCalledTimes(1) // and nothing was reloaded as if it had worked
    expect(getMe).toHaveBeenCalledOnce() // nor was "who am I" asked again
    expect(screen.getByRole('button', { name: 'Make Olga a member' })).toBeEnabled()
  })

  it('says it plainly when there was no answer at all', async () => {
    const user = userEvent.setup()
    changeAccount.mockRejectedValueOnce(new Error('Network Error'))
    renderPage()
    await rows()
    await user.click(screen.getByRole('button', { name: 'Make Ana an owner' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not change the account. Try again.')
  })

  it('a new action clears the previous message', async () => {
    const user = userEvent.setup()
    renderPage()
    await rows()
    await user.click(screen.getByRole('button', { name: 'Make Ana an owner' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Ana is now an owner.')

    changeAccount.mockRejectedValueOnce(new Error('Network Error'))
    await user.click(screen.getByRole('button', { name: 'Make Ana an owner' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})

describe('things that must not cross over', () => {
  it('a double click changes the account once, and every button is disabled while it runs', async () => {
    const user = userEvent.setup()
    let finish: () => void = () => undefined
    changeAccount.mockReturnValue(new Promise<AdminUser>((resolve) => (finish = () => resolve(account(2)))))
    renderPage()
    await rows()
    await user.dblClick(screen.getByRole('button', { name: 'Make Ana an owner' }))

    expect(changeAccount).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Make Ana an owner' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Turn off Ana' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Make Olga a member' })).toBeDisabled() // another row cannot start something meanwhile

    await act(async () => finish())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Turn off Ana' })).toBeEnabled())
  })

  it('also disables the Turn on button while a change runs', async () => {
    const user = userEvent.setup()
    let finish: () => void = () => undefined
    changeAccount.mockReturnValue(new Promise<AdminUser>((resolve) => (finish = () => resolve(account(2)))))
    listAccounts.mockResolvedValue(
      list([olga, account(2, { display_name: 'Ana' }), account(3, { display_name: 'Ben', is_active: false })]),
    )
    renderPage()
    await rows()
    await user.click(screen.getByRole('button', { name: 'Make Ana an owner' }))
    expect(screen.getByRole('button', { name: 'Turn on Ben' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Turn on Ben' }))
    expect(changeAccount).toHaveBeenCalledOnce()
    await act(async () => finish())
  })

  it('ignores a "load more" that finishes after a change reloaded the list', async () => {
    const user = userEvent.setup()
    let resolveMore: (value: AdminUserList) => void = () => undefined
    listAccounts.mockResolvedValueOnce(list([olga, account(2)], 3))
    renderPage()
    await rows()

    listAccounts.mockReturnValueOnce(new Promise((resolve) => (resolveMore = resolve)))
    await user.click(screen.getByRole('button', { name: 'Load more' }))
    listAccounts.mockResolvedValueOnce(list([olga, account(2, { display_name: 'After reload' })]))
    await user.click(screen.getByRole('button', { name: /Make .* an owner/ }))
    await screen.findByText('After reload')

    await act(async () => resolveMore(list([account(9, { display_name: 'Late extra' })], 3)))
    expect(screen.queryByText('Late extra')).not.toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'Loading…' })).not.toBeInTheDocument() // the button is not stuck
  })
})

describe('the accounts page: confirmations', () => {
  it('focus the safe button, give focus back on cancel, and ignore the second click of a double click', async () => {
    const user = userEvent.setup({ delay: null })
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Turn off Ana' }))
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()

    fireEvent.click(screen.getByRole('button', { name: 'Yes, turn off' }), { detail: 2 })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }), { detail: 2 })
    expect(changeAccount).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('button', { name: 'Turn off Ana' })).toHaveFocus()
  })

  it('gives focus back to "Make member" when that was the question', async () => {
    const user = userEvent.setup({ delay: null })
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Make Olga a member' }))

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.getByRole('button', { name: 'Make Olga a member' })).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Turn off Olga' })).not.toHaveFocus()
  })
})
