import { useEffect, useState } from 'react'

/** `value`, but only after it has stopped changing for `delayMs`; used so typing in a search box does not ask the server on every key. */
export function useDebounced<T>(value: T, delayMs = 300): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])
  return settled
}
