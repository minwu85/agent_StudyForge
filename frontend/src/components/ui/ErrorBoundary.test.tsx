import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { lazy, Suspense } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ErrorBoundary } from './ErrorBoundary'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

// React reports what a boundary catches; the reports are expected here.
const quiet = () => vi.spyOn(console, 'error').mockImplementation(() => undefined)

function Broken(): never {
  throw new Error('a bug')
}

describe('ErrorBoundary', () => {
  it('shows what is inside while nothing is wrong', () => {
    render(
      <ErrorBoundary>
        <p>All well</p>
      </ErrorBoundary>,
    )
    expect(screen.getByText('All well')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says so, with a heading, instead of leaving a white page, and reloads when asked', async () => {
    quiet()
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })
    const user = userEvent.setup()
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    )

    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'This page could not be shown' })).toBeInTheDocument()
    expect(reload).not.toHaveBeenCalled() // never on its own: it could go round for ever
    await user.click(screen.getByRole('button', { name: 'Reload the page' }))
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('catches a page whose code could not be downloaded', async () => {
    quiet()
    const Missing = lazy(() => Promise.reject(new Error('Failed to fetch dynamically imported module')))
    render(
      <ErrorBoundary>
        <Suspense fallback={<p>Loading</p>}>
          <Missing />
        </Suspense>
      </ErrorBoundary>,
    )
    expect(await screen.findByRole('button', { name: 'Reload the page' })).toBeInTheDocument()
  })
})
