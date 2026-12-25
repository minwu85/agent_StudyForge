import { announceMessagesChanged } from '../lib/messagesChanged'
import type {
  OverallSkill,
  PlacementAnswer,
  PlacementState,
  PlacementStatus,
  SkillsResponse,
  TopicSkill,
} from '../types/Skill'
import { api } from './api'

export async function getSkills(): Promise<SkillsResponse> {
  const { data } = await api.get<SkillsResponse>('/skills')
  return data
}

export async function setTopicLevel(topic: string, level: number): Promise<TopicSkill> {
  const { data } = await api.put<TopicSkill>(`/skills/topics/${encodeURIComponent(topic)}`, { level })
  return data
}

export async function setOverallLevel(level: number): Promise<OverallSkill> {
  const { data } = await api.put<OverallSkill>('/skills/overall', { level })
  return data
}

export async function markEventsSeen(): Promise<{ marked: number }> {
  const { data } = await api.post<{ marked: number }>('/skills/events/seen')
  announceMessagesChanged() // it reads the level-up messages too
  return data
}

/** Starts the placement quiz, or resumes the unfinished one. */
export async function startPlacement(): Promise<PlacementState> {
  const { data } = await api.post<PlacementState>('/skills/placement')
  return data
}

export async function answerPlacement(runId: number, answer: PlacementAnswer): Promise<PlacementState> {
  const { data } = await api.post<PlacementState>(`/skills/placement/${runId}/answer`, answer)
  return data
}

export async function skipPlacement(): Promise<PlacementStatus> {
  const { data } = await api.post<PlacementStatus>('/skills/placement/skip')
  return data
}
