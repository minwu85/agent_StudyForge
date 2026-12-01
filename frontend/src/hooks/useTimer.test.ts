import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { formatSeconds, useTimer } from './useTimer'

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

// Real time passes in small steps and React re-renders between them. One big jump inside a single act() would
// batch the updates and let a self-re-arming timer tick only once, which is a test artefact, not behaviour.
const advance = (ms: number) => {
  for (let elapsed = 0; elapsed < ms; elapsed += 250) {
    act(() => void vi.advanceTimersByTime(Math.min(250, ms - elapsed)))
  }
}

describe('useTimer', () => {
  it('starts at the full time and counts down', () => {
    const { result } = renderHook(() => useTimer(10, () => {}))
    expect(result.current).toBe(10)

    advance(3000)

    expect(result.current).toBe(7)
  })

  it('calls onExpire exactly once when it reaches zero, and stays at zero', () => {
    const onExpire = vi.fn()
    const { result } = renderHook(() => useTimer(5, onExpire))

    advance(5000)
    expect(onExpire).toHaveBeenCalledTimes(1)
    advance(10_000)

    expect(onExpire).toHaveBeenCalledTimes(1)
    expect(result.current).toBe(0)
  })

  it('does nothing without a time limit', () => {
    const onExpire = vi.fn()
    const { result } = renderHook(() => useTimer(null, onExpire))

    advance(60_000)

    expect(result.current).toBeNull()
    expect(onExpire).not.toHaveBeenCalled()
  })

  it('starts counting once a limit arrives later (a quiz loads after the first render)', () => {
    const { result, rerender } = renderHook(({ total }) => useTimer(total, () => {}), {
      initialProps: { total: null as number | null },
    })
    expect(result.current).toBeNull()

    rerender({ total: 8 })
    expect(result.current).toBe(8)
    advance(2000)

    expect(result.current).toBe(6)
  })

  it('uses the wall clock, so a throttled background tab cannot slow the exam down', () => {
    // Browsers throttle timers in hidden tabs. Simulate: 60 real seconds pass, but only one timer tick fires.
    const onExpire = vi.fn()
    const { result } = renderHook(() => useTimer(30, onExpire))

    vi.setSystemTime(Date.now() + 60_000)
    advance(1000)

    expect(result.current).toBe(0)
    expect(onExpire).toHaveBeenCalledTimes(1)
  })

  it('catches up immediately when the tab becomes visible again', () => {
    const onExpire = vi.fn()
    const { result } = renderHook(() => useTimer(30, onExpire))

    vi.setSystemTime(Date.now() + 45_000) // the tab was hidden and no timer fired at all
    act(() => void document.dispatchEvent(new Event('visibilitychange')))

    expect(result.current).toBe(0)
    expect(onExpire).toHaveBeenCalledTimes(1)
  })

  it('stops checking after unmount', () => {
    const onExpire = vi.fn()
    const { unmount } = renderHook(() => useTimer(5, onExpire))

    unmount()
    advance(10_000)

    expect(onExpire).not.toHaveBeenCalled()
  })

  it('always calls the latest onExpire, even if the callback changes while counting', () => {
    const first = vi.fn()
    const second = vi.fn()
    const { rerender } = renderHook(({ cb }) => useTimer(5, cb), { initialProps: { cb: first } })

    advance(1000)
    rerender({ cb: second })
    advance(5000)

    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('reports the true remaining time after a long gap, not one tick of it', () => {
    const { result } = renderHook(() => useTimer(100, () => {}))

    vi.setSystemTime(Date.now() + 40_000)
    advance(1000)

    expect(result.current).toBe(59) // 100 - 41 seconds of wall-clock time
  })
})

describe('formatSeconds', () => {
  it.each([
    [0, '0:00'],
    [5, '0:05'],
    [60, '1:00'],
    [75, '1:15'],
    [900, '15:00'],
    [3599, '59:59'],
  ])('%i seconds is %s', (seconds, text) => {
    expect(formatSeconds(seconds)).toBe(text)
  })
})
