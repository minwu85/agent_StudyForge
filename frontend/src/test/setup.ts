import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => {
  cleanup()
})

// jsdom has no layout to scroll and prints "not implemented" when asked. The tests that care spy on this.
window.scrollTo = () => undefined
