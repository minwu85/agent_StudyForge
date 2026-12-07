import { afterEach, describe, expect, it, vi } from 'vitest'
import { trapTab } from './focusTrap'

function dialog(html: string): HTMLElement {
  const el = document.createElement('div')
  el.innerHTML = html
  document.body.appendChild(el)
  return el
}

const press = (key: string, shiftKey = false) => ({ key, shiftKey, preventDefault: vi.fn() })

afterEach(() => {
  document.body.innerHTML = ''
})

describe('trapTab', () => {
  it('wraps from the last control to the first, and from the first back to the last with Shift', () => {
    const el = dialog('<button id="a">A</button><input id="b" /><button id="c">C</button>')
    const [a, , c] = [...el.querySelectorAll<HTMLElement>('button, input')]

    c.focus()
    const forward = press('Tab')
    trapTab(forward, el)
    expect(forward.preventDefault).toHaveBeenCalled()
    expect(a).toHaveFocus()

    const backward = press('Tab', true)
    trapTab(backward, el)
    expect(backward.preventDefault).toHaveBeenCalled()
    expect(c).toHaveFocus()
  })

  it('leaves Tab alone in the middle of the dialog, so the browser moves focus as usual', () => {
    const el = dialog('<button>A</button><button id="m">M</button><button>C</button>')
    el.querySelector<HTMLElement>('#m')!.focus()
    const event = press('Tab')
    trapTab(event, el)
    expect(event.preventDefault).not.toHaveBeenCalled()
  })

  it('pulls focus back in when it is outside the dialog', () => {
    const el = dialog('<button id="a">A</button><button>B</button>')
    const outside = document.createElement('button')
    document.body.appendChild(outside)
    outside.focus()
    const event = press('Tab')
    trapTab(event, el)
    expect(event.preventDefault).toHaveBeenCalled()
    expect(el.querySelector('#a')).toHaveFocus()
  })

  it('skips disabled controls when finding the first and last', () => {
    const el = dialog('<button id="a">A</button><button id="z">Z</button><button disabled>off</button>')
    el.querySelector<HTMLElement>('#z')!.focus()
    trapTab(press('Tab'), el)
    expect(el.querySelector('#a')).toHaveFocus()
  })

  it('keeps focus where it is when the dialog has nothing focusable', () => {
    const el = dialog('<p>nothing to press</p>')
    const event = press('Tab')
    trapTab(event, el)
    expect(event.preventDefault).toHaveBeenCalled()
  })

  it('ignores every other key', () => {
    const el = dialog('<button id="a">A</button><button id="b">B</button>')
    el.querySelector<HTMLElement>('#b')!.focus()
    const event = press('Enter')
    trapTab(event, el)
    expect(event.preventDefault).not.toHaveBeenCalled()
    expect(el.querySelector('#b')).toHaveFocus()
  })
})
