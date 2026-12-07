import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { NotFound } from './NotFound'

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<p>the home page</p>} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('NotFound', () => {
  it('says the page is not found and names the path that was asked for', () => {
    renderAt('/no/such/page')
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument()
    expect(screen.getByText('/no/such/page')).toBeInTheDocument()
  })

  it('gives a way back: a link to Home that works', async () => {
    const user = userEvent.setup()
    renderAt('/typo')
    const home = screen.getByRole('link', { name: 'Go to Home' })
    expect(home).toHaveAttribute('href', '/')
    await user.click(home)
    expect(screen.getByText('the home page')).toBeInTheDocument()
  })

  it('points at the command palette', () => {
    renderAt('/typo')
    expect(screen.getByText('Ctrl K')).toBeInTheDocument()
  })
})
