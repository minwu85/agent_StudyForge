import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { MobileMenu } from './MobileMenu'

describe('MobileMenu: clicking its blank space', () => {
  it('keeps focus in the dialog, so Escape still closes it', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(
      <MemoryRouter>
        <MobileMenu onClose={onClose} />
      </MemoryRouter>,
    )

    await user.click(screen.getByText('All pages'))
    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement)
    await user.keyboard('{Escape}')

    expect(onClose).toHaveBeenCalled()
  })
})
