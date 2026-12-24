import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { CommandPalette } from './CommandPalette'
import { COMMANDS, NAV_ITEMS, filterCommands, titleFor } from './navigation'

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

function renderPalette(onClose = vi.fn()) {
  render(
    <MemoryRouter initialEntries={['/']}>
      <CommandPalette onClose={onClose} />
      <Where />
    </MemoryRouter>,
  )
  return { onClose }
}

const labels = () => screen.getAllByRole('option').map((o) => o.textContent)

describe('CommandPalette', () => {
  it('focuses the search box and lists every command', () => {
    renderPalette()
    expect(screen.getByRole('combobox', { name: 'Search pages and actions' })).toHaveFocus()
    expect(screen.getAllByRole('option')).toHaveLength(COMMANDS.length)
  })

  it('keeps Tab inside the palette, so focus cannot wander to the page behind it', async () => {
    const user = userEvent.setup()
    renderPalette()
    const box = screen.getByRole('combobox', { name: 'Search pages and actions' })

    await user.tab()
    expect(box).toHaveFocus()
    await user.tab({ shift: true })
    expect(box).toHaveFocus()
  })

  it('narrows the list as you type, matching the label', async () => {
    const user = userEvent.setup()
    renderPalette()
    await user.keyboard('quiz')
    expect(labels()).toEqual(expect.arrayContaining(['Start a new quiz', 'Go to Quiz']))
    expect(labels()).not.toContain('Go to Home')
  })

  it('finds a command by its keywords, not just its label', async () => {
    const user = userEvent.setup()
    renderPalette()
    await user.keyboard('pdf')
    expect(labels()).toEqual(['Upload a document'])
  })

  it('needs every word to match, in any order', async () => {
    const user = userEvent.setup()
    renderPalette()
    await user.keyboard('quiz new')
    expect(labels()).toEqual(['Start a new quiz'])
  })

  it('says so when nothing matches, and Enter then does nothing', async () => {
    const user = userEvent.setup()
    const { onClose } = renderPalette()
    await user.keyboard('zzzz{Enter}')
    expect(screen.getByText(/Nothing matches/)).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByTestId('where')).toHaveTextContent('/')
  })

  it('highlights the first result and moves with the arrow keys, wrapping at both ends', async () => {
    const user = userEvent.setup()
    renderPalette()
    const selected = () => screen.getAllByRole('option').findIndex((o) => o.getAttribute('aria-selected') === 'true')

    expect(selected()).toBe(0)
    await user.keyboard('{ArrowDown}{ArrowDown}')
    expect(selected()).toBe(2)
    await user.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}')
    expect(selected()).toBe(COMMANDS.length - 1)
    await user.keyboard('{ArrowDown}')
    expect(selected()).toBe(0)
  })

  it('points aria-activedescendant at the highlighted option', async () => {
    const user = userEvent.setup()
    renderPalette()
    await user.keyboard('{ArrowDown}')
    const active = screen.getByRole('combobox').getAttribute('aria-activedescendant')
    expect(document.getElementById(active as string)).toHaveAttribute('aria-selected', 'true')
  })

  it('goes to the highlighted command on Enter and closes', async () => {
    const user = userEvent.setup()
    const { onClose } = renderPalette()
    await user.keyboard('coding{Enter}')
    expect(screen.getByTestId('where')).toHaveTextContent('/coding')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('goes to the command you click', async () => {
    const user = userEvent.setup()
    const { onClose } = renderPalette()
    await user.click(screen.getByRole('option', { name: 'Upload a document' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/documents')
    expect(onClose).toHaveBeenCalled()
  })

  it('closes on Escape without going anywhere', async () => {
    const user = userEvent.setup()
    const { onClose } = renderPalette()
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('where')).toHaveTextContent('/')
  })

  it('closes when the backdrop is clicked, but not when the box itself is', async () => {
    const user = userEvent.setup()
    const { onClose } = renderPalette()
    await user.click(screen.getByRole('dialog'))
    expect(onClose).not.toHaveBeenCalled()
    await user.click(screen.getByRole('dialog').parentElement as HTMLElement)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('goes back to the first result after you change the search', async () => {
    const user = userEvent.setup()
    renderPalette()
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}')
    await user.keyboard('q')
    expect(screen.getAllByRole('option')[0]).toHaveAttribute('aria-selected', 'true')
  })

  it('gives focus back to what had it before, when it closes', () => {
    // The button keeps the same place in the tree whether or not the palette is open, so it isn't remounted.
    const Host = ({ open }: { open: boolean }) => (
      <MemoryRouter>
        <button>opener</button>
        {open && <CommandPalette onClose={() => undefined} />}
      </MemoryRouter>
    )
    const { rerender } = render(<Host open={false} />)
    screen.getByRole('button', { name: 'opener' }).focus()

    rerender(<Host open />)
    expect(screen.getByRole('combobox')).toHaveFocus()

    rerender(<Host open={false} />)
    expect(screen.getByRole('button', { name: 'opener' })).toHaveFocus()
  })
})

describe('navigation helpers', () => {
  it('every command points at a real page', () => {
    // Pages in the sidebar, plus pages reached from elsewhere (the account menu, the levels page). App.test.tsx opens every one of them.
    const pages = new Set([...NAV_ITEMS.map((i) => i.to), '/profile', '/skills/placement'])
    for (const command of COMMANDS) expect(pages.has(command.to), command.label).toBe(true)
  })

  it('an empty search lists everything and spaces are ignored', () => {
    expect(filterCommands('')).toHaveLength(COMMANDS.length)
    expect(filterCommands('   ')).toHaveLength(COMMANDS.length)
  })

  it('search is not case sensitive', () => {
    expect(filterCommands('PDF')).toEqual(filterCommands('pdf'))
  })

  it.each([
    ['/', 'Home'],
    ['/tutor', 'Tutor'],
    ['/quiz/setup', 'Quiz'],
    ['/quiz/3', 'Exam'],
    ['/results/3', 'Results'],
    ['/history', 'History'],
    ['/unknown', 'StudyForge'],
    ['/settings', 'Settings'],
    ['/admin/users', 'Accounts'],
    ['/skills', 'My levels'],
    ['/skills/placement', 'Placement quiz'],
    ['/skillsx', 'StudyForge'],
    // Only a whole path segment counts: a longer word that merely starts the same is not the page.
    ['/historyx', 'StudyForge'],
    ['/settingsfoo', 'StudyForge'],
    ['/tutoring', 'StudyForge'],
    ['/quiz/setupx', 'Exam'],
    ['/results', 'StudyForge'],
  ])('titleFor(%s) is %s', (path, title) => {
    expect(titleFor(path)).toBe(title)
  })
})

describe('CommandPalette: clicking its blank space', () => {
  it('keeps focus in the dialog, so Escape still closes it', async () => {
    const user = userEvent.setup()
    const { onClose } = renderPalette()

    await user.click(screen.getByText('Esc'))
    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement)
    await user.keyboard('{Escape}')

    expect(onClose).toHaveBeenCalled()
  })

  it('keeps Shift+Tab inside from there', async () => {
    const user = userEvent.setup()
    renderPalette()

    await user.click(screen.getByText('Esc'))
    await user.tab({ shift: true })

    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement)
  })
})
