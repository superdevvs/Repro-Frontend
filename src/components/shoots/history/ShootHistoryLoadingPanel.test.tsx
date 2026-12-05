// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { DashboardRouteSkeleton } from '@/components/layout/DashboardRouteSkeleton'
import { ShootHistoryLoadingPanel } from './ShootHistoryLoadingPanel'
import { SHOOT_HISTORY_VIEW_KEY } from './shootHistoryViewPreference'

afterEach(() => {
  cleanup()
  localStorage.removeItem(SHOOT_HISTORY_VIEW_KEY)
})

describe('Shoot History loading', () => {
  it('switches from the date-grouped List placeholder to the configured masonry Grid', () => {
    const { rerender } = render(<ShootHistoryLoadingPanel view="list" tab="delivered" columns={3} />)
    expect(screen.getByRole('status').getAttribute('data-shoot-history-loading')).toBe('list')
    expect(screen.getByRole('status').querySelector('[data-shoot-history-grid]')).toBe(null)

    rerender(<ShootHistoryLoadingPanel view="grid" tab="delivered" columns={3} compact />)
    const status = screen.getByRole('status')
    expect(status.getAttribute('data-shoot-history-loading')).toBe('grid')
    expect(status.querySelectorAll('.masonry-grid-col')).toHaveLength(3)
    expect(status.textContent).toContain('Loading shoot history')
  })

  it('uses the stored view for the route skeleton and lets the explicit view take precedence', () => {
    localStorage.setItem(SHOOT_HISTORY_VIEW_KEY, 'grid')
    const { rerender } = render(<DashboardRouteSkeleton pathname="/shoot-history" />)
    expect(screen.getByRole('status').getAttribute('data-shoot-history-loading')).toBe('grid')

    rerender(<DashboardRouteSkeleton pathname="/shoot-history" search="?tab=delivered&view=list" />)
    expect(screen.getByRole('status').getAttribute('data-shoot-history-loading')).toBe('list')
  })

  it('uses the report’s List default while its route is loading', () => {
    localStorage.setItem(SHOOT_HISTORY_VIEW_KEY, 'grid')
    render(<DashboardRouteSkeleton pathname="/shoot-history" search="?tab=history" />)
    expect(screen.getByRole('status').getAttribute('data-shoot-history-loading')).toBe('list')
  })
})
