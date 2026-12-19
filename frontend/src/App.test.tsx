import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AppRoutes } from './App'
import { COMMANDS, NAV_ITEMS } from './components/layout/navigation'
import { ACCENTS } from './components/ui/accents'

// Pages ask the backend for their data; here nothing ever answers, so each page stays on its first screen.
vi.mock('./services/api', () => {
  const pending = () => new Promise(() => undefined)
  return { api: { get: pending, post: pending, put: pending, patch: pending, delete: pending } }
})

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

const withoutQuery = (to: string) => to.split('?')[0]

describe('the route table', () => {
  // A link to a path with no route leaves the page body empty, which is how a missing route would show up.
  it.each(NAV_ITEMS.map((item) => [item.label, item.to]))('the sidebar link "%s" (%s) opens a page', (_label, to) => {
    renderAt(to)
    expect(screen.getByRole('main')).not.toBeEmptyDOMElement()
    expect(screen.getByRole('main').textContent?.trim()).not.toBe('')
  })

  it.each(COMMANDS.map((command) => [command.label, withoutQuery(command.to)]))(
    'the palette command "%s" (%s) opens a page',
    (_label, to) => {
      renderAt(to)
      expect(screen.getByRole('main').textContent?.trim()).not.toBe('')
    },
  )

  // Each page opens with the colour of its own sidebar entry; a page that names another section's path would not.
  it.each(NAV_ITEMS.filter((item) => item.to !== '/').map((item) => [item.label, item.to, item.accent] as const))(
    'the %s page (%s) opens with its own section colour',
    (_label, to, accent) => {
      renderAt(to)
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

  it('shows the Settings page at /settings', () => {
    renderAt('/settings')
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
  })

  // Before 0.1.16 a path that matched no route rendered a blank screen, with no sidebar and no way back.
  it.each(['/no-such-page', '/settings/extra', '/quiz', '/results'])(
    'a path that is not a page (%s) shows "Page not found" inside the layout',
    (path) => {
      renderAt(path)
      expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument()
      expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument()
      expect(screen.getByRole('main')).toContainElement(screen.getByRole('link', { name: 'Go to Home' }))
    },
  )

  it('does not show "Page not found" for a real page', () => {
    renderAt('/settings')
    expect(screen.queryByRole('heading', { name: 'Page not found' })).not.toBeInTheDocument()
  })
})
