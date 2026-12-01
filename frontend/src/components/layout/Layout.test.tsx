import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { Layout } from './Layout'

const EXPECTED = [
  ['Home', '/'],
  ['Assistant', '/assistant'],
  ['Documents', '/documents'],
  ['Study', '/study'],
  ['Tutor', '/tutor'],
  ['Quiz', '/quiz/setup'],
  ['Coding', '/coding'],
  ['Progress', '/progress'],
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
})
