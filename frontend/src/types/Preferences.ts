export type WidgetId = 'numbers' | 'recent' | 'goal' | 'activity' | 'material' | 'jump'

export interface WidgetSetting {
  id: WidgetId
  visible: boolean
}

/** How one person arranged Home. The widgets are in the order they show. */
export interface DashboardPreferences {
  welcome_note: string | null
  widgets: WidgetSetting[]
}
