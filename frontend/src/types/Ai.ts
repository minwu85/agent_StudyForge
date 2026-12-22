export interface AiStatus {
  /** The server's owner has set a model up (switched on, with a key). */
  available: boolean
  /** This person has switched AI answers on for their own account. */
  enabled: boolean
  provider: string
  model: string | null
  daily_limit: number
  used_today: number
}
