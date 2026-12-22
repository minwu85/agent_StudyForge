import type { LevelInfo, PlacementState, SkillEvent, SkillsResponse, TopicSkill } from '../types/Skill'

export const LEVELS: LevelInfo[] = [
  { level: 1, name: 'Beginner', from_rating: 0 },
  { level: 2, name: 'Developing', from_rating: 1050 },
  { level: 3, name: 'Competent', from_rating: 1150 },
  { level: 4, name: 'Advanced', from_rating: 1250 },
  { level: 5, name: 'Expert', from_rating: 1350 },
]

const NAMES = LEVELS.map((l) => l.name)

export function topic(name: string, overrides: Partial<TopicSkill> = {}): TopicSkill {
  const level = overrides.level ?? 2
  return {
    topic: name,
    level,
    level_name: NAMES[level - 1],
    rating: 1100,
    answers: 12,
    rated: true,
    source: 'practice',
    progress: 0.4,
    suggested_level: null,
    suggested_name: null,
    ...overrides,
  }
}

export function event(id: number, name: string, to: number): SkillEvent {
  return {
    id,
    topic: name,
    from_level: to - 1,
    to_level: to,
    to_name: NAMES[to - 1],
    created_at: '2026-12-22T10:00:00Z',
  }
}

export function skills(overrides: Partial<SkillsResponse> = {}): SkillsResponse {
  return {
    overall: { level: 2, name: 'Developing', starting_level: null, rated_topics: 2 },
    placement: { status: 'not_started', run_id: null },
    topics: [topic('Databases', { level: 3 }), topic('Networks', { level: 2 })],
    events: [],
    levels: LEVELS,
    ...overrides,
  }
}

export function question(id: number, text = `Question ${id}`) {
  return {
    id,
    topic: 'Databases',
    question_text: text,
    option_a: `Alpha ${id}`,
    option_b: `Bravo ${id}`,
    option_c: `Charlie ${id}`,
    option_d: `Delta ${id}`,
    difficulty: 'medium' as const,
  }
}

export function running(answered: number, total = 8, id = 7): PlacementState {
  return { id, status: 'in_progress', answered, total, question: question(100 + answered), result: null }
}
