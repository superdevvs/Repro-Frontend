import type { AvailableTab, ShootHistoryDisplayMode } from './shootHistoryUtils'

export const SHOOT_HISTORY_VIEW_KEY = 'shootHistory_viewMode'
export const SHOOT_HISTORY_PINNED_TABS_KEY = 'shootHistory_pinnedTabs'

export function parseShootHistoryView(value: string | null): ShootHistoryDisplayMode | null {
  return value === 'grid' || value === 'photos' || value === 'list' || value === 'map' || value === 'calendar' ? value : null
}

export function readStoredShootHistoryView(): ShootHistoryDisplayMode {
  try {
    return parseShootHistoryView(window.localStorage.getItem(SHOOT_HISTORY_VIEW_KEY)) ?? 'list'
  } catch {
    return 'list'
  }
}

export function readPinnedShootHistoryTabs(): AvailableTab[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(SHOOT_HISTORY_PINNED_TABS_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((tab): tab is AvailableTab => typeof tab === 'string') : []
  } catch {
    return []
  }
}

export function operationalShootHistoryView(tab: AvailableTab, view: ShootHistoryDisplayMode): ShootHistoryDisplayMode {
  if (tab === 'scheduled' && view === 'photos') return 'grid'
  if (tab === 'hold' && view === 'calendar') return 'list'
  return view
}

export function initialShootReportView(requested: ShootHistoryDisplayMode | null, preferred: ShootHistoryDisplayMode): ShootHistoryDisplayMode {
  return requested ?? (preferred === 'calendar' ? 'calendar' : 'list')
}
