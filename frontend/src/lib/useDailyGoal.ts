import { useCallback, useEffect, useRef, useState } from 'react'
import { clampGoal, DEFAULT_GOAL, loadGoal, saveGoal, storedGoal } from './dailyGoal'

export interface DailyGoalState {
  goal: number | null // null while it is loading
  unavailable: boolean // it could not be read, so it cannot be changed
  saveFailed: boolean
  change: (goal: number) => void
  retry: () => void // read it again, after it could not be
}

export function useDailyGoal(): DailyGoalState {
  const [goal, setGoal] = useState<number | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const saved = useRef(DEFAULT_GOAL) // what the server has
  const asked = useRef(0)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    loadGoal()
      .then((loaded) => {
        saved.current = loaded
        setGoal(loaded)
      })
      .catch(() => {
        setUnavailable(true)
        setGoal(storedGoal() ?? DEFAULT_GOAL)
      })
  }, [attempt])

  const retry = useCallback(() => {
    setUnavailable(false)
    setGoal(null)
    setAttempt((n) => n + 1)
  }, [])

  // Shown at once and saved behind. If the newest save fails, the number goes back to what the server has.
  const change = useCallback((next: number) => {
    const wanted = clampGoal(next)
    const mine = ++asked.current
    setGoal(wanted)
    setSaveFailed(false)
    saveGoal(wanted)
      .then(() => {
        saved.current = wanted
      })
      .catch(() => {
        if (mine !== asked.current) return
        setGoal(saved.current)
        setSaveFailed(true)
      })
  }, [])

  return { goal, unavailable, saveFailed, change, retry }
}
