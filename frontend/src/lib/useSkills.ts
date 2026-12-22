import { useCallback, useEffect, useState } from 'react'
import { getSkills } from '../services/skillApi'
import type { SkillsResponse } from '../types/Skill'

/**
 * The person's levels, loaded once when the page opens. `failed` is true when they could not be loaded; a page decides
 * whether that matters (the levels page says so, Home and Results carry on without them). `reload` fetches them again.
 */
export function useSkills() {
  const [skills, setSkills] = useState<SkillsResponse | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let current = true
    getSkills()
      .then((data) => {
        if (current) setSkills(data)
      })
      .catch(() => {
        if (current) setFailed(true)
      })
    return () => {
      current = false
    }
  }, [])

  const reload = useCallback(async () => {
    try {
      setSkills(await getSkills())
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [])

  return { skills, failed, reload }
}
