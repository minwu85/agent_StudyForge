import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AppRoutes } from './App'
import { COMMANDS, NAV_ITEMS } from './components/layout/navigation'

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

  it('shows the Settings page at /settings', () => {
    renderAt('/settings')
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
  })
})
