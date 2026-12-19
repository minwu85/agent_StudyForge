import { render, screen } from '@testing-library/react'
import { UserRound } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { NAV_ITEMS } from '../layout/navigation'
import { ACCENTS } from './accents'
import { PageHeader } from './PageHeader'

describe('PageHeader', () => {
  it('renders the title as the one level-1 heading', () => {
    render(<PageHeader path="/topics" title="Topics" />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Topics')
  })

  it.each(NAV_ITEMS.filter((item) => item.to !== '/'))('wears the sidebar colour of $label', ({ to, label, accent }) => {
    const { container } = render(<PageHeader path={to} title={label} />)
    const chip = container.querySelector('span') as HTMLElement
    expect(chip.className).toContain(ACCENTS[accent].chip)
  })

  it('hides the icon from assistive technology, so the heading is read alone', () => {
    const { container } = render(<PageHeader path="/history" title="History" />)
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })

  it('shows the title alone, without failing, for a path that has no navigation entry', () => {
    const { container } = render(<PageHeader path="/nowhere" title="Somewhere" />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Somewhere')
    expect(container.querySelector('svg')).toBeNull()
  })

  it('draws a page\'s own icon and colour when it is not in the sidebar', () => {
    const { container } = render(<PageHeader path="/profile" title="Profile" icon={UserRound} accent="rose" />)
    expect(container.querySelector('svg')).not.toBeNull()
    expect((container.querySelector('span') as HTMLElement).className).toContain(ACCENTS.rose.chip)
  })

  it('takes its spacing from the page, with a default', () => {
    const { container, rerender } = render(<PageHeader path="/topics" title="Topics" />)
    expect((container.firstChild as HTMLElement).className).toContain('mb-2')
    rerender(<PageHeader path="/topics" title="Topics" className="mb-6" />)
    expect((container.firstChild as HTMLElement).className).toContain('mb-6')
    expect((container.firstChild as HTMLElement).className).not.toContain('mb-2')
  })
})
