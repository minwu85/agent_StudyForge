/** The cards Home can show. The ids are the backend's (schemas/preferences.py). */

import type { WidgetId, WidgetSetting } from '../types/Preferences'

export const WIDGET_TITLES: Record<WidgetId, string> = {
  numbers: 'Your numbers',
  recent: 'Recent quizzes',
  goal: "Today's goal",
  activity: 'Last 14 days',
  material: 'Your material',
  jump: 'Jump to',
}

/** Cards that sit side by side; the rest take the whole width. */
export const SMALL_WIDGETS: ReadonlySet<WidgetId> = new Set(['goal', 'activity', 'material'])

export const STANDARD_LAYOUT: WidgetSetting[] = (Object.keys(WIDGET_TITLES) as WidgetId[]).map((id) => ({
  id,
  visible: true,
}))

export const NOTE_MAX = 280
