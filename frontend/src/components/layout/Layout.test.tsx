import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../../auth/AuthProvider'
import { Layout } from './Layout'

// Nobody is signed in: the menu shows "Sign in" (the menu itself is tested in UserMenu.test.tsx).
vi.mock('../../services/authApi', () => ({ getMe: vi.fn(async () => Promise.reject(new Error('401'))) }))

const EXPECTED = [
  ['Home', '/'],
  ['Assistant', '/assistant'],
  ['Documents', '/documents'],
  ['Study', '/study'],
  ['Tutor', '/tutor'],
  ['Topics', '/topics'],
  ['Quiz', '/quiz/setup'],
  ['Mistakes', '/mistakes'],
  ['Coding', '/coding'],
  ['Study plan', '/plan'],
  ['History', '/history'],
  ['Progress', '/progress'],
  ['My levels', '/skills'],
  ['Messages', '/messages'],
  ['Settings', '/settings'],
]

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route path="*" element={<p>page body</p>} />
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('Layout navigation', () => {
  it('links every page, in order, in the desktop sidebar', () => {
    const { container } = renderAt('/')
    const sidebar = container.querySelector('aside nav') as HTMLElement
    const links = within(sidebar).getAllByRole('link')
    expect(links.map((a) => [a.textContent?.trim(), a.getAttribute('href')])).toEqual(EXPECTED)
  })

  it('renders the page inside the shell', () => {
    renderAt('/anything')
    expect(screen.getByText('page body')).toBeInTheDocument()
  })

  it.each(EXPECTED.filter(([, href]) => href !== '/'))('highlights %s only when on %s', (label, href) => {
    const { container } = renderAt(href)
    const sidebar = container.querySelector('aside nav') as HTMLElement

    const active = within(sidebar).getAllByRole('link').filter((a) => a.getAttribute('aria-current') === 'page')

    expect(active.map((a) => a.textContent?.trim())).toEqual([label])
  })

  it('highlights Home only on the home page, not on every page', () => {
    const { container } = renderAt('/study')
    const sidebar = container.querySelector('aside nav') as HTMLElement
    const home = within(sidebar).getByRole('link', { name: 'Home' })

    expect(home).not.toHaveAttribute('aria-current')
  })

  it('groups the sidebar under Learn, Practice, Track and Preferences headings that are not links', () => {
    const { container } = renderAt('/')
    const sidebar = container.querySelector('aside nav') as HTMLElement

    for (const heading of ['Learn', 'Practice', 'Track', 'Preferences']) {
      expect(within(sidebar).getByText(heading)).toBeInTheDocument()
      expect(within(sidebar).queryByRole('link', { name: heading })).not.toBeInTheDocument()
    }
  })

  it.each([
    ['/', 'Home'],
    ['/history', 'History'],
    ['/quiz/setup', 'Quiz'],
    ['/quiz/12', 'Exam'],
    ['/results/12', 'Results'],
    ['/settings', 'Settings'],
    ['/nowhere', 'StudyForge'],
  ])('shows the title for %s in the top bar', (path, title) => {
    const { container } = renderAt(path)
    expect(container.querySelector('header p')).toHaveTextContent(title)
  })
})

describe('Layout on a phone', () => {
  it('has a bottom bar with the four main places and a More button', () => {
    renderAt('/')
    const bar = screen.getByRole('navigation', { name: 'Main (mobile)' })
    expect(within(bar).getAllByRole('link').map((a) => [a.textContent?.trim(), a.getAttribute('href')])).toEqual([
      ['Home', '/'],
      ['Topics', '/topics'],
      ['Quiz', '/quiz/setup'],
      ['Progress', '/progress'],
    ])
    expect(within(bar).getByRole('button', { name: 'More' })).toBeInTheDocument()
  })

  it('marks the current place in the bottom bar', () => {
    renderAt('/topics')
    const bar = screen.getByRole('navigation', { name: 'Main (mobile)' })
    expect(within(bar).getByRole('link', { name: 'Topics' })).toHaveAttribute('aria-current', 'page')
    expect(within(bar).getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current')
  })

  it('opens a menu of every page from More, and closes it with Escape', async () => {
    const user = userEvent.setup()
    renderAt('/')
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'More' }))
    const menu = screen.getByRole('dialog', { name: 'Menu' })
    expect(within(menu).getAllByRole('link').map((a) => [a.textContent?.trim(), a.getAttribute('href')])).toEqual(EXPECTED)

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'More' })).toHaveFocus()
  })

  it('goes to the page you pick in the menu and closes it', async () => {
    const user = userEvent.setup()
    const { container } = renderAt('/')

    await user.click(screen.getByRole('button', { name: 'More' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('link', { name: 'History' }))

    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument()
    expect(container.querySelector('header p')).toHaveTextContent('History')
  })

  it('closes the menu from its close button', async () => {
    const user = userEvent.setup()
    renderAt('/')
    await user.click(screen.getByRole('button', { name: 'More' }))
    await user.click(screen.getByRole('button', { name: 'Close menu' }))
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument()
  })
})

describe('Layout command palette', () => {
  it('is closed at first', () => {
    renderAt('/')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens with Ctrl+K and closes with Ctrl+K again', async () => {
    const user = userEvent.setup()
    renderAt('/')

    await user.keyboard('{Control>}k{/Control}')
    expect(screen.getByRole('dialog', { name: 'Command palette' })).toBeInTheDocument()

    await user.keyboard('{Control>}k{/Control}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens with Cmd+K', async () => {
    const user = userEvent.setup()
    renderAt('/')
    await user.keyboard('{Meta>}k{/Meta}')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('does not open for a plain k', async () => {
    const user = userEvent.setup()
    renderAt('/')
    await user.keyboard('k')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens from the search button', async () => {
    const user = userEvent.setup()
    renderAt('/')

    await user.click(screen.getAllByRole('button', { name: 'Search pages and actions' })[0])

    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('takes you to the page you pick, and closes', async () => {
    const user = userEvent.setup()
    const { container } = renderAt('/')

    await user.keyboard('{Control>}k{/Control}')
    await user.keyboard('histo{Enter}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(container.querySelector('header p')).toHaveTextContent('History')
  })
})

describe('Layout theme toggle', () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.localStorage.setItem('studyforge.theme', 'light')
  })
  afterEach(() => {
    delete document.documentElement.dataset.theme
  })

  it('starts from the saved theme and applies it to the page', () => {
    window.localStorage.setItem('studyforge.theme', 'dark')
    renderAt('/')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(screen.getAllByRole('button', { name: 'Switch to light mode' })).toHaveLength(2)
  })

  it('flips between light and dark, and remembers the choice', async () => {
    const user = userEvent.setup()
    renderAt('/')
    expect(document.documentElement.dataset.theme).toBe('light')

    await user.click(screen.getAllByRole('button', { name: 'Switch to dark mode' })[0])
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(window.localStorage.getItem('studyforge.theme')).toBe('dark')
    // both the desktop and the mobile button follow, because they share one state
    expect(screen.queryByRole('button', { name: 'Switch to dark mode' })).not.toBeInTheDocument()

    await user.click(screen.getAllByRole('button', { name: 'Switch to light mode' })[1])
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(window.localStorage.getItem('studyforge.theme')).toBe('light')
  })
})

describe('Layout page changes', () => {
  it('starts the fade again on a new path, and leaves the page alone when only the query changes', async () => {
    const user = userEvent.setup({ delay: null })
    render(
      <MemoryRouter initialEntries={['/study']}>
        <AuthProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route
                path="*"
                element={
                  <>
                    <Link to="/study?topic=Heaps">same page</Link>
                    <Link to="/tutor">other page</Link>
                  </>
                }
              />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    )
    const page = () => screen.getByRole('main').querySelector('.motion-page') as HTMLElement
    const first = page()

    await user.click(screen.getByRole('link', { name: 'same page' }))
    expect(page()).toBe(first)

    await user.click(screen.getByRole('link', { name: 'other page' }))
    expect(page()).not.toBe(first)
  })
})

describe('Layout: where a new page starts', () => {
  it('scrolls to the top on a new page, but not on back or when only the query changes', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
    const user = userEvent.setup({ delay: null })
    function Page() {
      const navigate = useNavigate()
      return (
        <>
          <Link to="/tutor">other page</Link>
          <Link to="?week=2">same page</Link>
          <button onClick={() => void navigate(-1)}>go back</button>
        </>
      )
    }
    render(
      <MemoryRouter initialEntries={['/study']}>
        <AuthProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route path="*" element={<Page />} />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    )
    expect(scrollTo).not.toHaveBeenCalled()

    await user.click(screen.getByRole('link', { name: 'other page' }))
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 0)

    await user.click(screen.getByRole('link', { name: 'same page' }))
    await user.click(screen.getByRole('button', { name: 'go back' }))
    await user.click(screen.getByRole('button', { name: 'go back' }))
    // Still not after going back and then changing only the query, which is a new entry on the same page.
    await user.click(screen.getByRole('link', { name: 'same page' }))
    expect(scrollTo).toHaveBeenCalledTimes(1)
    scrollTo.mockRestore()
  })
})
