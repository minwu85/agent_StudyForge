export interface AgentStep {
  step_order: number
  kind: string
  name: string
  ok: boolean
  duration_ms: number
  detail: string | null
}

export interface AgentChatResponse {
  run_id: number
  intent: string
  agent: string
  status: string
  reply: string
  data: Record<string, unknown>
  steps: AgentStep[]
}
