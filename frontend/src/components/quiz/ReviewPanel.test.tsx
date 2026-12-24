import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ReviewPanel, type ReviewItem } from './ReviewPanel'

const items: ReviewItem[] = [
  { number: 1, answered: true, flagged: false },
  { number: 2, answered: false, flagged: true },
  { number: 3, answered: false, flagged: false },
  { number: 4, answered: true, flagged: true },
]

function setup(overrides: Partial<Parameters<typeof ReviewPanel>[0]> = {}) {
  const props = { items, submitting: false, onBack: vi.fn(), onJump: vi.fn(), onSubmit: vi.fn(), ...overrides }
  render(<ReviewPanel {...props} />)
  return props
}

describe('ReviewPanel', () => {
  it('counts what is answered and flagged', () => {
    setup()
    expect(screen.getByRole('dialog', { name: 'Review your answers' })).toHaveTextContent('2 of 4 answered, 2 flagged.')
  })

  it('lists unanswered and flagged questions separately, each as a jump button', async () => {
    const user = userEvent.setup()
    const props = setup()

    const unanswered = screen.getByRole('heading', { name: 'Unanswered' }).nextElementSibling as HTMLElement
    const flagged = screen.getByRole('heading', { name: 'Flagged' }).nextElementSibling as HTMLElement
    expect(unanswered.textContent).toBe('23')
    expect(flagged.textContent).toBe('24')

    await user.click(screen.getAllByRole('button', { name: 'Go to question 3' })[0])
    expect(props.onJump).toHaveBeenCalledWith(3)
  })

  it('offers a plain "Submit now" and a reassuring message when nothing is missing', async () => {
    const user = userEvent.setup()
    const props = setup({ items: items.map((i) => ({ ...i, answered: true, flagged: false })) })

    expect(screen.getByText('Every question is answered and nothing is flagged.')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Unanswered' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Flagged' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Submit now' }))
    expect(props.onSubmit).toHaveBeenCalledTimes(1)
  })

  it('says how many are unanswered on the submit button', () => {
    setup()
    expect(screen.getByRole('button', { name: 'Submit with 2 unanswered' })).toBeInTheDocument()
  })

  it('still lets the student hand in with only flagged questions left', () => {
    setup({ items: items.map((i) => ({ ...i, answered: true })) })
    expect(screen.getByRole('button', { name: 'Submit now' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Flagged' })).toBeInTheDocument()
  })

  it('disables submitting while a submit is in flight', () => {
    setup({ submitting: true })
    expect(screen.getByRole('button', { name: 'Submitting…' })).toBeDisabled()
  })

  it('goes back from the button and from Escape', async () => {
    const user = userEvent.setup()
    const props = setup()

    await user.click(screen.getByRole('button', { name: 'Back to exam' }))
    expect(props.onBack).toHaveBeenCalledTimes(1)

    await user.keyboard('{Escape}')
    expect(props.onBack).toHaveBeenCalledTimes(2)
  })

  it('keeps Tab inside the dialog, wrapping from the last control to the first and back', async () => {
    const user = userEvent.setup()
    setup()
    const back = screen.getByRole('button', { name: 'Back to exam' })
    const submit = screen.getByRole('button', { name: /^Submit with/ })
    const firstJump = screen.getAllByRole('button', { name: /^Go to question/ })[0]

    submit.focus()
    await user.tab()
    expect(firstJump).toHaveFocus() // wrapped to the first control in the dialog

    await user.tab({ shift: true })
    expect(submit).toHaveFocus() // and back round to the last

    back.focus()
    await user.tab()
    expect(submit).toHaveFocus() // an ordinary Tab still moves on inside the dialog
  })

  it('moves focus to "Back to exam" on open, and gives it back to the opener on close', async () => {
    const user = userEvent.setup()
    function Host() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button onClick={() => setOpen(true)}>Open</button>
          {open && (
            <ReviewPanel items={items} submitting={false} onBack={() => setOpen(false)} onJump={vi.fn()} onSubmit={vi.fn()} />
          )}
        </>
      )
    }
    render(<Host />)

    await user.click(screen.getByRole('button', { name: 'Open' }))
    expect(screen.getByRole('button', { name: 'Back to exam' })).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus()
  })
})

describe('ReviewPanel: clicking blank space', () => {
  it.each([
    ['inside the box', () => screen.getByRole('heading', { name: 'Ready to hand in?' })],
    ['on the dimmed page around it', () => screen.getByRole('dialog').parentElement as HTMLElement],
  ])('%s keeps focus in the dialog, so Escape still goes back', async (_, where) => {
    const user = userEvent.setup()
    const onBack = vi.fn()
    render(<ReviewPanel items={[]} submitting={false} onBack={onBack} onJump={vi.fn()} onSubmit={vi.fn()} />)

    await user.click(where())
    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement)
    await user.keyboard('{Escape}')

    expect(onBack).toHaveBeenCalled()
  })
})
