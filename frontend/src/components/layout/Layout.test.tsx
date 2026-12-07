import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Layout } from './Layout'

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
  ['History', '/history'],
  ['Progress', '/progress'],
  ['Settings', '/settings'],
]

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="*" element={<p>page body</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

describe('Layout navigation', () => {
  it('links every page, in order, in both the desktop sidebar and the mobile top bar', () => {
    const { container } = renderAt('/')
    const sidebar = container.querySelector('aside nav') as HTMLElement
    const topBar = container.querySelector('.md\\:hidden nav') as HTMLElement

    for (const area of [sidebar, topBar]) {
      const links = within(area).getAllByRole('link')
      expect(links.map((a) => [a.textContent?.trim(), a.getAttribute('href')])).toEqual(EXPECTED)
    }
  })

  it('renders the page inside the shell', () => {
    renderAt('/anything')
    expect(screen.getByText('page body')).toBeInTheDocument()
  })

  it.each(EXPECTED.filter(([, href]) => href !== '/'))('highlights %s only when on %s', (label, href) => {
    const { container } = renderAt(href)
    const sidebar = container.querySelector('aside nav') as HTMLElement

    const active = within(sidebar).getAllByRole('link').filter((a) => a.className.includes('bg-leaf-100'))

    expect(active.map((a) => a.textContent?.trim())).toEqual([label])
  })

  it('highlights Home only on the home page, not on every page', () => {
    const { container } = renderAt('/study')
    const sidebar = container.querySelector('aside nav') as HTMLElement
    const home = within(sidebar).getByRole('link', { name: 'Home' })

    expect(home.className).not.toContain('bg-leaf-100')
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
