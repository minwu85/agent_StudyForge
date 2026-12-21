import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDebounced } from './useDebounced'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('useDebounced', () => {
  it('starts with the value it is given', () => {
    const { result } = renderHook(() => useDebounced('a', 300))
    expect(result.current).toBe('a')
  })

  it('keeps the old value until the new one has stopped changing for the delay', () => {
    const { result, rerender } = renderHook(({ value }) => useDebounced(value, 300), { initialProps: { value: 'a' } })
    rerender({ value: 'b' })
    act(() => vi.advanceTimersByTime(299))
    expect(result.current).toBe('a')
    act(() => vi.advanceTimersByTime(1))
    expect(result.current).toBe('b')
  })

  it('restarts the wait on every change, so only the last value arrives', () => {
    const { result, rerender } = renderHook(({ value }) => useDebounced(value, 300), { initialProps: { value: 'a' } })
    rerender({ value: 'b' })
    act(() => vi.advanceTimersByTime(200))
    rerender({ value: 'c' })
    act(() => vi.advanceTimersByTime(200))
    expect(result.current).toBe('a') // 'b' never settled
    act(() => vi.advanceTimersByTime(100))
    expect(result.current).toBe('c')
  })

  it('leaves no timer behind when it goes away', () => {
    const { rerender, unmount } = renderHook(({ value }) => useDebounced(value, 300), { initialProps: { value: 'a' } })
    rerender({ value: 'b' })
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
