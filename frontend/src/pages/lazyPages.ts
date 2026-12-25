import { lazy, type ComponentType } from 'react'

/**
 * Each of these pages is downloaded when it is first opened (0.26.0), so the first visit fetches less. Home and the
 * sign-in pages are not here: they are what somebody sees first.
 */
const loaders = {
  Accounts: () => import('./Admin/Accounts').then((m) => m.Accounts),
  Assistant: () => import('./Assistant/Assistant').then((m) => m.Assistant),
  Coding: () => import('./Coding/Coding').then((m) => m.Coding),
  Documents: () => import('./Documents/Documents').then((m) => m.Documents),
  History: () => import('./History/History').then((m) => m.History),
  Messages: () => import('./Messages/Messages').then((m) => m.Messages),
  Mistakes: () => import('./Mistakes/Mistakes').then((m) => m.Mistakes),
  NotFound: () => import('./NotFound/NotFound').then((m) => m.NotFound),
  Placement: () => import('./Skills/Placement').then((m) => m.Placement),
  Plan: () => import('./Plan/Plan').then((m) => m.Plan),
  Profile: () => import('./Profile/Profile').then((m) => m.Profile),
  Progress: () => import('./Progress/Progress').then((m) => m.Progress),
  Quiz: () => import('./Quiz/Quiz').then((m) => m.Quiz),
  QuizSetup: () => import('./QuizSetup/QuizSetup').then((m) => m.QuizSetup),
  Results: () => import('./Results/Results').then((m) => m.Results),
  Settings: () => import('./Settings/Settings').then((m) => m.Settings),
  Skills: () => import('./Skills/Skills').then((m) => m.Skills),
  Study: () => import('./Study/Study').then((m) => m.Study),
  Topics: () => import('./Topics/Topics').then((m) => m.Topics),
  Tutor: () => import('./Tutor/Tutor').then((m) => m.Tutor),
} satisfies Record<string, () => Promise<ComponentType>>

const page = (load: () => Promise<ComponentType>) => lazy(async () => ({ default: await load() }))

export const Accounts = page(loaders.Accounts)
export const Assistant = page(loaders.Assistant)
export const Coding = page(loaders.Coding)
export const Documents = page(loaders.Documents)
export const History = page(loaders.History)
export const Messages = page(loaders.Messages)
export const Mistakes = page(loaders.Mistakes)
export const NotFound = page(loaders.NotFound)
export const Placement = page(loaders.Placement)
export const Plan = page(loaders.Plan)
export const Profile = page(loaders.Profile)
export const Progress = page(loaders.Progress)
export const Quiz = page(loaders.Quiz)
export const QuizSetup = page(loaders.QuizSetup)
export const Results = page(loaders.Results)
export const Settings = page(loaders.Settings)
export const Skills = page(loaders.Skills)
export const Study = page(loaders.Study)
export const Topics = page(loaders.Topics)
export const Tutor = page(loaders.Tutor)

/** Downloads every page's code without showing it, so a test does not wait for it in the middle of a check. */
export const loadAllPages = () => Promise.all(Object.values(loaders).map((load) => load()))
