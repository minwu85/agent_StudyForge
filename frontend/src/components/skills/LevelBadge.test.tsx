import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ACCENTS } from '../ui/accents'
import { LevelBadge } from './LevelBadge'
import { LEVEL_ACCENTS } from './levels'

const pips = (container: HTMLElement) => Array.from(container.querySelectorAll('[aria-hidden="true"] > span'))

describe('LevelBadge', () => {
  it.each([1, 2, 3, 4, 5])('fills exactly %i of five pips at level %i', (level) => {
    const { container } = render(<LevelBadge level={level} name="Name" />)
    const all = pips(container)
    expect(all).toHaveLength(5)
    expect(all.filter((pip) => !pip.className.includes('opacity-25'))).toHaveLength(level)
    expect(all.slice(0, level).every((pip) => !pip.className.includes('opacity-25'))).toBe(true)
  })

  it('writes the level in words, so colour is never the only signal', () => {
    render(<LevelBadge level={3} name="Competent" />)
    expect(screen.getByText('Competent', { exact: false })).toHaveTextContent('Competent, level 3 of 5')
  })

  it('wears the colour of its level, and every level has its own', () => {
    const { container } = render(<LevelBadge level={4} name="Advanced" />)
    expect(container.firstElementChild?.className).toContain(ACCENTS[LEVEL_ACCENTS[4]].chip)
    expect(new Set(Object.values(LEVEL_ACCENTS)).size).toBe(5)
  })

  it('falls back to a plain chip for a level it does not know', () => {
    const { container } = render(<LevelBadge level={9} name="Mystery" />)
    expect(container.firstElementChild?.className).toContain(ACCENTS.stone.chip)
  })
})
