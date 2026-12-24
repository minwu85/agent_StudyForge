import type { PlanResponse, PlanTask } from '../types/Plan'

export const task = (overrides: Partial<PlanTask> = {}): PlanTask => ({
  kind: 'review',
  title: 'Review Databases',
  reason: 'You got 2 of 5 right yesterday, so it comes back soon.',
  link: '/quiz/setup?topic=Databases&difficulty=easy',
  topic: 'Databases',
  level_name: 'Beginner',
  difficulty: 'easy',
  ...overrides,
})

export const plan = (overrides: Partial<PlanResponse> = {}): PlanResponse => ({
  date: '2026-12-24',
  has_level: true,
  tasks: [task()],
  done_today: [],
  upcoming: [],
  ...overrides,
})
