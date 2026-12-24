import { useCallback, useEffect, useRef } from 'react'
import { useNavigate, type NavigateOptions } from 'react-router-dom'

/**
 * `navigate`, for use after waiting for the server: it does nothing once the page that asked has been left, so a slow
 * answer cannot pull someone away from where they have gone since.
 */
export function usePageNavigate() {
  const navigate = useNavigate()
  const here = useRef(true)

  useEffect(() => {
    here.current = true
    return () => {
      here.current = false
    }
  }, [])

  return useCallback(
    (to: string, options?: NavigateOptions) => {
      if (here.current) void navigate(to, options)
    },
    [navigate],
  )
}
