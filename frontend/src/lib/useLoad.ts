import { useCallback, useEffect, useState } from 'react'

/**
 * Asks for something when the page opens, and again on `retry`. `data` is undefined until an answer arrives.
 * `load` must be the same function from one render to the next: a module's function, not one written inline.
 */
export function useLoad<T>(load: () => Promise<T>) {
  const [attempt, setAttempt] = useState(0)
  const [data, setData] = useState<T>()
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)

  useEffect(() => {
    let stale = false
    load()
      .then((loaded) => {
        if (!stale) setData(() => loaded)
      })
      .catch((error: unknown) => {
        if (!stale) setFailure({ error })
      })
    return () => {
      stale = true
    }
  }, [load, attempt])

  const retry = useCallback(() => {
    setFailure(null)
    setAttempt((n) => n + 1)
  }, [])

  return { data, failure, retry }
}
