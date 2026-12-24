import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { usePageNavigate } from './usePageNavigate'

function Page() {
  const navigate = usePageNavigate()
  return <button onClick={() => navigate('/next')}>go</button>
}

describe('usePageNavigate', () => {
  // Strict mode mounts, unmounts and mounts again: the page must count as present afterwards.
  it('navigates from a page that is still there, strict mode included', async () => {
    const user = userEvent.setup()
    render(
      <StrictMode>
        <MemoryRouter>
          <Routes>
            <Route path="/" element={<Page />} />
            <Route path="/next" element={<p>Next page</p>} />
          </Routes>
        </MemoryRouter>
      </StrictMode>,
    )

    await user.click(screen.getByRole('button', { name: 'go' }))

    expect(screen.getByText('Next page')).toBeInTheDocument()
  })
})
