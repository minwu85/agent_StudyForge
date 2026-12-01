import { useEffect, useRef, useState } from 'react'

const CHECK_EVERY_MS = 250

interface Reading {
  total: number
  left: number
}

/**
 * Counts down from `totalSeconds`, calling `onExpire` once when it reaches zero.
 *
 * The remaining time is computed from a deadline on the wall clock, not by counting timer ticks. Browsers
 * throttle timers in background tabs, so a tick-counting clock runs slow when the tab is hidden and would give
 * a student extra time; a deadline stays correct however late the checks run.
 */
export function useTimer(totalSeconds: number | null, onExpire: () => void) {
  const [reading, setReading] = useState<Reading | null>(null)
  const onExpireRef = useRef(onExpire)

  useEffect(() => {
    onExpireRef.current = onExpire
  })

  useEffect(() => {
    if (totalSeconds === null) return

    const deadline = Date.now() + totalSeconds * 1000
    let expired = false

    const check = () => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      setReading((previous) =>
        previous && previous.total === totalSeconds && previous.left === left ? previous : { total: totalSeconds, left },
      )
      if (left === 0 && !expired) {
        expired = true
        clearInterval(id)
        onExpireRef.current()
      }
    }

    const id = setInterval(check, CHECK_EVERY_MS)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', check)
    }
  }, [totalSeconds])

  if (totalSeconds === null) return null
  return reading && reading.total === totalSeconds ? reading.left : totalSeconds
}

export function formatSeconds(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}
