import { configure, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, type AxiosResponse } from 'axios'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from './App'
import { COMMANDS, NAV_ITEMS } from './components/layout/navigation'
import { ACCENTS } from './components/ui/accents'
import { loadAllPages } from './pages/lazyPages'
import * as authApi from './services/authApi'
import type { User } from './types/Auth'

// Pages ask the backend for their data; here nothing ever answers, so each page stays on its first screen.
vi.mock('./services/api', () => {
  const pending = () => new Promise(() => undefined)
  return { api: { get: pending, post: pending, put: pending, patch: pending, delete: pending }, setUnauthorizedHandler: () => undefined }
})
vi.mock('./services/authApi', () => ({ getMe: vi.fn(), login: vi.fn(), register: vi.fn(), logout: vi.fn() }))
const getMe = vi.mocked(authApi.getMe)

const ANA: User = { id: 1, email: 'ana@example.com', display_name: 'Ana', role: 'user', avatar_colour: 'leaf', created_at: '2026-12-01T10:00:00' }
const refused = (status: number) => new AxiosError('x', 'E', undefined, undefined, { status, data: {} } as AxiosResponse)

// Each check draws the whole app; with every file running at once that can take over the usual second.
configure({ asyncUtilTimeout: 5000 })

// Pages are downloaded when first opened; the download is done here so no check waits for it.
beforeAll(async () => {
  await loadAllPages()
}, 60_000)

beforeEach(() => {
  getMe.mockReset().mockResolvedValue(ANA) // signed in, unless a test says otherwise
})

function Where() {
  const location = useLocation()
  return <p data-testid="where">{location.pathname + location.search}</p>
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
      <Where />
    </MemoryRouter>,
  )
}

/** A page inside the layout: waits until the person is known to be signed in, which is when the sidebar appears. */
async function renderPage(path: string) {
  const view = renderAt(path)
  await screen.findByRole('navigation', { name: 'Main' })
  await waitFor(() => expect(screen.queryByText('Loading the page…')).not.toBeInTheDocument())
  return view
}

const withoutQuery = (to: string) => to.split('?')[0]

describe('the route table', () => {
  // A link to a path with no route leaves the page body empty, which is how a missing route would show up.
  it.each(NAV_ITEMS.map((item) => [item.label, item.to]))('the sidebar link "%s" (%s) opens a page', async (_label, to) => {
    await renderPage(to)
    expect(screen.getByRole('main')).not.toBeEmptyDOMElement()
    expect(screen.getByRole('main').textContent?.trim()).not.toBe('')
  })

  it.each(COMMANDS.map((command) => [command.label, withoutQuery(command.to)]))(
    'the palette command "%s" (%s) opens a page',
    async (_label, to) => {
      await renderPage(to)
      expect(screen.getByRole('main').textContent?.trim()).not.toBe('')
    },
  )

  // Each page opens with the colour of its own sidebar entry; a page that names another section's path would not.
  it.each(NAV_ITEMS.filter((item) => item.to !== '/').map((item) => [item.label, item.to, item.accent] as const))(
    'the %s page (%s) opens with its own section colour',
    async (_label, to, accent) => {
      await renderPage(to)
      const heading = screen.getByRole('heading', { level: 1 })
      const chip = heading.previousElementSibling as HTMLElement | null
      expect(chip, `no icon square before the heading of ${to}`).not.toBeNull()
      expect(chip!.className).toContain(ACCENTS[accent].chip)
    },
  )

  // The sign-in pages are whole screens of their own, not pages inside the sidebar layout.
  it.each([
    ['/login', 'Sign in'],
    ['/register', 'Create your account'],
  ])('%s opens the %s screen without the sidebar', (path, heading) => {
    renderAt(path)
    expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()
  })

  it('shows the Settings page at /settings', async () => {
    await renderPage('/settings')
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
  })

  // Before 0.1.16 a path that matched no route rendered a blank screen, with no sidebar and no way back.
  it.each(['/no-such-page', '/settings/extra', '/quiz', '/results'])(
    'a path that is not a page (%s) shows "Page not found" inside the layout',
    async (path) => {
      await renderPage(path)
      expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument()
      expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument()
      expect(screen.getByRole('main')).toContainElement(screen.getByRole('link', { name: 'Go to Home' }))
    },
  )

  it('has an Accounts page at /admin/users, and a member who opens it is told it is for owners', async () => {
    await renderPage('/admin/users')
    expect(screen.getByRole('heading', { level: 1, name: 'Accounts' })).toBeInTheDocument()
    expect(screen.getByText('Only an owner can manage accounts.')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Page not found' })).not.toBeInTheDocument()
  })

  it('does not show "Page not found" for a real page', async () => {
    await renderPage('/settings')
    expect(screen.queryByRole('heading', { name: 'Page not found' })).not.toBeInTheDocument()
  })
})

describe('moving between pages (0.26.0)', () => {
  const announced = () => screen.getByTestId('page-announcer')

  it.each([
    ['/', 'Home'],
    ['/messages', 'Messages'],
    ['/quiz/setup', 'Quiz'],
    ['/quiz/7', 'Exam'],
    ['/results/7', 'Results'],
    ['/skills/placement', 'Placement quiz'],
    ['/admin/users', 'Accounts'],
    ['/no-such-page', 'Page not found'],
  ])('%s names the browser tab "%s", and does not announce the page that was loaded', async (path, name) => {
    await renderPage(path)
    expect(document.title).toBe(`${name} · StudyForge`)
    expect(announced()).toBeEmptyDOMElement()
  })

  it.each([
    ['/login', 'Sign in'],
    ['/register', 'Create your account'],
  ])('%s names the browser tab too', (path, name) => {
    renderAt(path)
    expect(document.title).toBe(`${name} · StudyForge`)
  })

  it('renames the tab and says the new page, leaving focus on a link that is still there', async () => {
    const user = userEvent.setup()
    await renderPage('/')
    const link = within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Settings' })

    await user.click(link)

    expect(document.title).toBe('Settings · StudyForge')
    expect(announced()).toHaveTextContent('Settings page')
    expect(link).toHaveFocus()
  })

  it('moves focus to the new page when the link that was followed is gone with the old one', async () => {
    const user = userEvent.setup()
    await renderPage('/no-such-page')

    await user.click(screen.getByRole('link', { name: 'Go to Home' }))

    expect(screen.getByRole('main')).toHaveFocus()
    expect(document.title).toBe('Home · StudyForge')
  })

  it('offers "Skip to main content" first, which goes there without changing the address', async () => {
    const user = userEvent.setup()
    await renderPage('/settings')

    await user.tab()
    const skip = screen.getByRole('link', { name: 'Skip to main content' })
    expect(skip).toHaveFocus()
    await user.keyboard('{Enter}')

    expect(screen.getByRole('main')).toHaveFocus()
    expect(screen.getByTestId('where')).toHaveTextContent('/settings')
  })
})

describe('private pages (0.20.2)', () => {
  it('sends a visitor to the sign-in page and remembers where they were going', async () => {
    getMe.mockRejectedValue(refused(401))
    renderAt('/mistakes')
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent('/login?next=%2Fmistakes')
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()
  })

  it('keeps the query part of the address, so a link such as a pre-filled quiz setup survives sign-in', async () => {
    getMe.mockRejectedValue(refused(401))
    renderAt('/quiz/setup?topic=Heaps&difficulty=easy')
    await screen.findByRole('heading', { level: 1, name: 'Sign in' })
    expect(screen.getByTestId('where')).toHaveTextContent('/login?next=%2Fquiz%2Fsetup%3Ftopic%3DHeaps%26difficulty%3Deasy')
  })

  it('does not put a redundant ?next on a visitor who simply opened the home page', async () => {
    getMe.mockRejectedValue(refused(401))
    renderAt('/')
    await screen.findByRole('heading', { level: 1, name: 'Sign in' })
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/login$/)
  })

  it('shows a neutral screen, not the app, until it knows who is signed in', () => {
    getMe.mockReturnValue(new Promise(() => undefined))
    renderAt('/progress')
    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()
    expect(screen.queryByRole('main')).not.toBeInTheDocument()
  })

  it('says the server cannot be reached, rather than asking for a sign-in that could not work, and can try again', async () => {
    const user = userEvent.setup()
    getMe.mockRejectedValueOnce(new Error('Network Error'))
    renderAt('/progress')
    expect(await screen.findByRole('heading', { name: /Can.t reach StudyForge/ })).toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent('/progress') // not redirected

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('navigation', { name: 'Main' })).toBeInTheDocument()
  })

  it('treats a 500 from the server like an unreachable server, not like being signed out', async () => {
    getMe.mockRejectedValue(refused(500))
    renderAt('/progress')
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('keeps /login and /register open to everyone', async () => {
    getMe.mockRejectedValue(refused(401))
    renderAt('/register')
    expect(await screen.findByRole('heading', { level: 1, name: 'Create your account' })).toBeInTheDocument()
  })
})
