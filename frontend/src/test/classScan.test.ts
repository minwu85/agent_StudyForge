import { describe, expect, it } from 'vitest'
import { classColours, contrastNeeded } from './classScan'

describe('classColours', () => {
  it('finds the text colour and the background in one class string', () => {
    expect(classColours('rounded px-3 bg-leaf-600 text-white')).toEqual({ text: 'white', bg: 'leaf-600', large: false })
  })

  it('has no background when the string sets none, and no result when it sets no text colour', () => {
    expect(classColours('text-sm text-stone-500')).toEqual({ text: 'stone-500', bg: null, large: false })
    expect(classColours('rounded bg-white p-4')).toBeNull()
  })

  it('ignores hover, disabled and other variants, which describe another state', () => {
    expect(classColours('text-stone-700 hover:text-white hover:bg-leaf-800')).toEqual({
      text: 'stone-700',
      bg: null,
      large: false,
    })
    expect(classColours('hover:text-white')).toBeNull()
  })

  it('counts a background with an opacity as its plain colour', () => {
    expect(classColours('bg-leaf-50/90 text-stone-700')?.bg).toBe('leaf-50')
  })

  it('reads a [--on:colour] marker as the surface the text sits on, and the last of marker and bg wins', () => {
    expect(classColours('text-white [--on:teal-700]')).toEqual({ text: 'white', bg: 'teal-700', large: false })
    expect(classColours('bg-white/15 text-white [--on:teal-700]')?.bg).toBe('teal-700')
    expect(classColours('[--on:teal-700] bg-leaf-50 text-stone-900')?.bg).toBe('leaf-50')
    expect(classColours('text-white [--on:teal]')?.bg).toBeNull()
  })

  it('takes the last one when a string sets two', () => {
    expect(classColours('text-stone-500 text-red-700')?.text).toBe('red-700')
  })

  it('does not mistake a font size for a colour, and marks the big sizes as large', () => {
    expect(classColours('text-sm text-stone-600')?.text).toBe('stone-600')
    for (const size of ['xl', '2xl', '3xl', '4xl']) expect(classColours(`text-${size} text-stone-900`)?.large).toBe(true)
    expect(classColours('text-lg text-stone-900')?.large).toBe(false)
  })
})

describe('contrastNeeded', () => {
  it('is 3 for large text and 4.5 for everything else', () => {
    expect(contrastNeeded(true)).toBe(3)
    expect(contrastNeeded(false)).toBe(4.5)
  })
})
