import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import React, { useRef, useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, renderHook, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { Calendar, Clock } from 'lucide-react'

import { ShootHistoryView, type ShootHistoryViewProps } from './ShootHistoryView'
import { ShootHistoryGrid } from './ShootHistoryGrid'
import type { ShootHistorySort } from './shootHistorySorting'
import { DEFAULT_SHOOT_HISTORY_PAGE_SIZE, type ShootHistoryPageSize } from './shootHistoryPageSize'
import { useShootHistoryGridColumns } from '@/hooks/useShootHistoryGridColumns'
import { CompletedAlbumCard } from './CompletedAlbumCard'
import { HoldOnShootCard } from './HoldOnShootCard'
import { SharedShootCard } from '@/components/shoots/SharedShootCard'
import { UserPreferencesProvider } from '@/contexts/UserPreferencesContext'
import type { ShootData } from '@/types/shoots'

vi.mock('@/hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light' }) }))
vi.mock('@/hooks/use-media-query', () => ({ useMediaQuery: () => false }))
import {
  DEFAULT_HISTORY_FILTERS,
  DEFAULT_OPERATIONAL_FILTERS,
  type HistoryFiltersState,
  type AvailableTab,
  type ShootHistoryDisplayMode,
} from './shootHistoryUtils'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const glassShoot = {
  id: 'glass-shoot',
  scheduledDate: '2026-09-11', time: '09:00', status: 'delivered', workflowStatus: 'delivered',
  heroImage: 'https://images.example.test/property.jpg',
  media: { images: [{ url: 'https://images.example.test/property.jpg' }] },
  client: { name: 'Example Client', email: 'client@example.com', phone: '202-555-0100' },
  photographer: { name: 'Example Photographer' },
  location: { address: '123 Sample Street', city: 'Washington', state: 'DC', zip: '20001', fullAddress: '123 Sample Street, Washington DC' },
  services: ['HDR Photography', 'Floor Plan'],
  payment: { baseQuote: 250, taxRate: 0, taxAmount: 0, totalQuote: 250, totalPaid: 250 },
  notes: { editingNotes: 'Keep natural colors', approvalNotes: 'Confirmed access' },
} as unknown as ShootData

const renderGlassCard = (node: React.ReactNode) => (
  <UserPreferencesProvider>{node}</UserPreferencesProvider>
)

describe('Shoot History glass cards', () => {
  it.each([
    ['completed', (compact: boolean) => <CompletedAlbumCard shoot={glassShoot} compact={compact} onSelect={vi.fn()} isAdmin viewerRole="admin" />],
    ['scheduled', (compact: boolean) => <SharedShootCard shoot={glassShoot} compact={compact} role="admin" />],
    ['on hold', (compact: boolean) => <HoldOnShootCard shoot={glassShoot} compact={compact} onSelect={vi.fn()} isAdmin viewerRole="admin" />],
  ] as const)('preserves all %s card details and typography while applying glass only in three-column mode', (_name, card) => {
    const { container, rerender } = render(renderGlassCard(card(false)))
    const standardText = container.textContent
    const headingClasses = container.querySelector('h3')?.className
    expect(container.querySelector('.shoot-glass-card')).toBeNull()

    rerender(renderGlassCard(card(true)))
    expect(container.querySelector('.shoot-glass-card')).not.toBeNull()
    const panel = container.querySelector('.shoot-glass-panel')
    expect(panel).not.toBeNull()
    expect(panel).toHaveTextContent('HDR Photography')
    expect(panel).toHaveTextContent('Floor Plan')
    expect(panel).toHaveTextContent('Example Client')
    expect(panel).toHaveTextContent('Example Photographer')
    expect(panel).toHaveTextContent('Keep natural colors')
    expect(container.textContent).toBe(standardText)
    expect(container.querySelector('h3')?.className).toBe(headingClasses)

    rerender(renderGlassCard(card(false)))
    expect(container.querySelector('.shoot-glass-card')).toBeNull()
    expect(container.querySelector('.shoot-glass-panel')).toBeNull()
    expect(container.textContent).toBe(standardText)
  })

  it('keeps hidden hero images hidden and uses the service cover on image failure', () => {
    const { container, rerender } = render(renderGlassCard(<SharedShootCard shoot={glassShoot} compact hideHeroImage role="admin" />))
    expect(container.querySelector('img')).toBeNull()
    rerender(renderGlassCard(<CompletedAlbumCard shoot={glassShoot} compact onSelect={vi.fn()} />))
    const image = container.querySelector('img')!
    expect(image).toHaveClass('shoot-glass-card-image')
    expect(image).toHaveAttribute('src', 'https://images.example.test/property.jpg')
    act(() => image.dispatchEvent(new Event('error')))
    expect(container.querySelector('img[src="https://images.example.test/property.jpg"]')).toBeNull()
    expect(container.querySelector('[data-delivery-spotlight]')).not.toBeNull()
  })

  it.each([
    ['completed', <CompletedAlbumCard shoot={glassShoot} compact onSelect={vi.fn()} />],
    ['scheduled', <SharedShootCard shoot={glassShoot} compact role="admin" />],
  ] as const)('keeps the %s photo in its own clear hero and supplies its colors to the detail extension', (_name, card) => {
    const { container } = render(renderGlassCard(card))
    const image = container.querySelector('img')!
    expect(image.parentElement).toHaveClass('shoot-glass-hero')
    expect(container.querySelector('.shoot-glass-card')).toHaveStyle({
      '--shoot-glass-image': 'url("https://images.example.test/property.jpg")',
    })
    expect(container.querySelectorAll('img')).toHaveLength(1)
    expect(container.querySelector('.shoot-glass-panel > .shoot-glass-blur')).toHaveAttribute('aria-hidden', 'true')
  })

  it.each([
    ['completed', <CompletedAlbumCard shoot={glassShoot} compact onSelect={vi.fn()} isAdmin viewerRole="admin" />],
    ['scheduled', <SharedShootCard shoot={glassShoot} compact role="admin" />],
  ] as const)('aligns the %s photographer label and name with the right content edge', (_name, card) => {
    const { getByText } = render(renderGlassCard(card))
    const block = getByText('Example Photographer').parentElement
    expect(block).toHaveClass('text-right')
    expect(block?.querySelector('div')).toHaveClass('justify-end')
  })

  it('retains download interactions without opening the card', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn(), onDownload = vi.fn()
    render(renderGlassCard(<CompletedAlbumCard shoot={glassShoot} compact onSelect={onSelect} onDownload={onDownload} />))
    await user.click(screen.getByRole('button', { name: 'Downloads' }))
    expect(onDownload).toHaveBeenCalledWith(glassShoot, 'full')
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('opens from the delivered grid cover and retains the card as the focus target', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(renderGlassCard(<CompletedAlbumCard shoot={glassShoot} onSelect={onSelect} />))
    const card = screen.getByRole('group', { name: 'Open shoot for 123 Sample Street' })
    const image = screen.getByAltText('123 Sample Street')
    vi.spyOn(image.parentElement!, 'getBoundingClientRect').mockReturnValue(new DOMRect(31, 50, 240, 160))
    Object.defineProperties(image, { complete: { value: true }, naturalWidth: { value: 1200 } })

    await user.click(image)

    expect(onSelect).toHaveBeenCalledWith(glassShoot, {
      rect: { left: 31, top: 50, width: 240, height: 160 },
      imageUrl: glassShoot.heroImage,
      trigger: card,
    })
  })

  it.each([
    ['scheduled', (onSelect: (shoot: ShootData) => void) => <SharedShootCard shoot={glassShoot} role="admin" hideHeroImage animateOverview onSelect={onSelect} />],
    ['on hold', (onSelect: (shoot: ShootData) => void) => <HoldOnShootCard shoot={glassShoot} onSelect={onSelect} />],
  ] as const)('opens the %s overview from the card rectangle with no visible cover', async (_name, card) => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(renderGlassCard(card(onSelect)))
    const trigger = screen.getByRole('group', { name: 'Open shoot for 123 Sample Street' })
    vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue(new DOMRect(18, 26, 200, 230))

    await user.tab()
    expect(trigger).toHaveFocus()
    await user.keyboard('{Enter}')

    expect(onSelect).toHaveBeenCalledWith(glassShoot, {
      rect: { left: 18, top: 26, width: 200, height: 230 },
      trigger,
    })
  })

  it('copies address and client contact from a completed card without opening it', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    render(renderGlassCard(<CompletedAlbumCard shoot={glassShoot} compact onSelect={onSelect} isAdmin viewerRole="admin" />))

    await user.click(screen.getByRole('button', { name: 'Copy address' }))
    await user.click(screen.getByRole('button', { name: 'Copy client name' }))
    await user.click(screen.getByRole('button', { name: 'Copy client email' }))
    await user.click(screen.getByRole('button', { name: 'Copy client phone' }))

    expect(writeText.mock.calls.map((call) => call[0])).toEqual([
      '123 Sample Street',
      'Example Client',
      'client@example.com',
      '202-555-0100',
    ])
    expect(onSelect).not.toHaveBeenCalled()
  })
})

describe('Shoot History grid transitions', () => {
  it.each([false, true])('animates only actual column switches with reduced motion set to %s', (reduced) => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: reduced, addEventListener: vi.fn(), removeEventListener: vi.fn() })))
    const container = document.createElement('div')
    Object.defineProperty(container, 'clientWidth', { value: 1100 })
    const grid = document.createElement('div')
    grid.className = 'masonry-grid'
    const cancel = vi.fn()
    const animate = vi.fn(() => ({ cancel }))
    Object.defineProperty(grid, 'animate', { value: animate })
    container.appendChild(grid)
    const ref = { current: container }
    const { rerender, unmount } = renderHook(
      ({ preferred }: { preferred: 3 | 4 }) => useShootHistoryGridColumns(ref, preferred),
      { initialProps: { preferred: 4 } },
    )

    expect(animate).not.toHaveBeenCalled()
    rerender({ preferred: 3 })
    expect(animate).toHaveBeenCalledTimes(reduced ? 0 : 1)
    if (!reduced) expect(animate).toHaveBeenCalledWith(
      [{ opacity: 0.7, transform: 'translateY(6px)' }, { opacity: 1, transform: 'translateY(0)' }],
      { duration: 180, easing: 'ease-out' },
    )
    rerender({ preferred: 4 })
    expect(animate).toHaveBeenCalledTimes(reduced ? 0 : 2)
    expect(cancel).toHaveBeenCalledTimes(reduced ? 0 : 1)
    unmount()
    expect(cancel).toHaveBeenCalledTimes(reduced ? 0 : 2)
  })
})

describe('Shoot History responsive grid columns', () => {
  it.each([
    [390, 1], [479, 1], [480, 2], [719, 2], [720, 3], [960, 3], [961, 4], [1440, 4],
  ])('fits a %ipx container without exceeding the preferred column count', (width, expected) => {
    const container = document.createElement('div')
    Object.defineProperty(container, 'clientWidth', { value: width })
    const ref = { current: container }
    const { result, rerender } = renderHook(
      ({ preferred }: { preferred: 3 | 4 }) => useShootHistoryGridColumns(ref, preferred),
      { initialProps: { preferred: 4 } },
    )

    expect(result.current).toBe(expected)
    rerender({ preferred: 3 })
    expect(result.current).toBe(Math.min(expected, 3))
    rerender({ preferred: 4 })
    expect(result.current).toBe(expected)
  })

  it('responds to sidebar/container resizing and disconnects its observer', () => {
    let resize = () => undefined
    const observe = vi.fn()
    const disconnect = vi.fn()
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) { resize = callback }
      observe = observe
      disconnect = disconnect
    })
    const container = document.createElement('div')
    let width = 1100
    Object.defineProperty(container, 'clientWidth', { get: () => width })
    const ref = { current: container }
    const { result, unmount } = renderHook(() => useShootHistoryGridColumns(ref, 4))

    expect(observe).toHaveBeenCalledWith(container)
    expect(result.current).toBe(4)
    act(() => { width = 700; resize() })
    expect(result.current).toBe(2)
    act(() => { width = 1100; resize() })
    expect(result.current).toBe(4)
    unmount()
    expect(disconnect).toHaveBeenCalledOnce()
  })

  it('falls back to window resize when ResizeObserver is unavailable', () => {
    vi.stubGlobal('ResizeObserver', undefined)
    const removeListener = vi.spyOn(window, 'removeEventListener')
    const container = document.createElement('div')
    let width = 1100
    Object.defineProperty(container, 'clientWidth', { get: () => width })
    const ref = { current: container }
    const { result, unmount } = renderHook(() => useShootHistoryGridColumns(ref, 3))

    expect(result.current).toBe(3)
    act(() => { width = 390; window.dispatchEvent(new Event('resize')) })
    expect(result.current).toBe(1)
    unmount()
    expect(removeListener).toHaveBeenCalledWith('resize', expect.any(Function))
  })
})

const noop = () => undefined
const emptyOptions = { clients: [], photographers: [], services: [] }

function ViewHarness({
  tab,
  initialView = 'grid',
  isAdmin = false,
  showPagination = false,
  paginationTotal = 1,
}: {
  tab: 'delivered' | 'history' | 'scheduled'
  initialView?: 'grid' | 'list'
  isAdmin?: boolean
  showPagination?: boolean
  paginationTotal?: number
}) {
  const gridContainerRef = useRef<HTMLDivElement>(null)
  const [activeTab, setActiveTab] = useState<AvailableTab>(tab)
  const [shootSort, setShootSort] = useState<ShootHistorySort>('date_desc')
  const [pageSize, setPageSize] = useState<ShootHistoryPageSize>(DEFAULT_SHOOT_HISTORY_PAGE_SIZE)
  const [gridColumns, setGridColumns] = useState<3 | 4>(4)
  const [viewMode, setViewMode] = useState<ShootHistoryDisplayMode>(
    tab === 'history' ? 'map' : initialView,
  )
  const [historyFilters, setHistoryFilters] = useState<HistoryFiltersState>({
    ...DEFAULT_HISTORY_FILTERS,
    viewAs: tab === 'history' ? initialView : 'map',
  })
  const props: ShootHistoryViewProps = {
    gridContainerRef,
    gridColumns,
    setGridColumns,
    isSuperAdmin: false,
    isAdmin,
    isEditingManager: false,
    activeTab,
    setActiveTab,
    tabsConfig: [
      ...(tab === 'scheduled' ? [{ value: 'scheduled' as const, label: 'Scheduled', icon: Calendar }] : []),
      { value: 'delivered', label: 'Delivery', icon: Calendar },
      { value: 'history', label: 'History', icon: Clock },
    ],
    pinnedTabs: new Set(),
    togglePinTab: noop,
    setIsBulkActionsOpen: noop,
    viewMode,
    shootSort,
    setShootSort,
    setViewMode,
    historyFilters,
    setHistoryFilters,
    operationalFiltersOpen: false,
    setOperationalFiltersOpen: noop,
    historyFiltersOpen: false,
    setHistoryFiltersOpen: noop,
    fetchOperationalData: noop,
    scheduledSubTab: 'all',
    setScheduledSubTab: noop,
    inProgressSubTab: 'all',
    setInProgressSubTab: noop,
    deliveredSubTab: 'all',
    setDeliveredSubTab: noop,
    hideDeliveredSubTabs: false,
    holdSubTab: 'all',
    setHoldSubTab: noop,
    historySubTab: 'all',
    setHistorySubTab: noop,
    operationalFilters: DEFAULT_OPERATIONAL_FILTERS,
    onOperationalFilterChange: noop,
    operationalOptions: emptyOptions,
    operationalServicesSelected: false,
    resetOperationalFilters: noop,
    operationalMeta: showPagination ? { current_page: 1, per_page: pageSize, total: paginationTotal } : null,
    operationalPage: 1,
    handleOperationalPageChange: noop,
    pageSize,
    onPageSizeChange: setPageSize,
    scheduledContent: null,
    completedContent: showPagination ? <div>Scheduled row</div> : null,
    holdOnContent: null,
    featuredContent: null,
    canViewHistory: true,
    historyOptions: emptyOptions,
    onHistoryFilterChange: noop,
    historyServicesSelected: false,
    defaultHistoryFilters: DEFAULT_HISTORY_FILTERS,
    resetHistoryFilters: noop,
    historyMeta: null,
    handleHistoryPageChange: noop,
    historyContent: null,
    calendarContent: <div>Calendar schedule</div>,
  }

  return (
    <>
      <ShootHistoryView {...props} />
      <output data-testid="shoot-sort">{shootSort}</output>
      <output data-testid="operational-view">{viewMode}</output>
      <output data-testid="history-view">{historyFilters.viewAs}</output>
    </>
  )
}

describe.each(['delivered', 'history'] as const)('Shoot History controls in %s', (tab) => {
  it('keeps Calendar selected across status tabs and hides page controls until leaving Calendar', async () => {
    const user = userEvent.setup()
    const { container } = render(<ViewHarness tab={tab} showPagination paginationTotal={35} />)
    const toolbar = within(container.querySelector('[data-desktop-display-controls]') as HTMLElement)
    await user.click(toolbar.getByRole('button', { name: 'Calendar view' }))
    expect(screen.getByText('Calendar schedule')).toBeInTheDocument()
    expect(toolbar.queryByRole('button', { name: 'Grid layout' })).not.toBeInTheDocument()
    expect(container.querySelector('[data-shoot-history-pagination]')).toBeNull()
    expect(screen.getByTestId('operational-view')).toHaveTextContent('calendar')
    expect(screen.getByTestId('history-view')).toHaveTextContent('calendar')
    await user.click(screen.getByRole('tab', { name: tab === 'history' ? 'Delivery' : 'History' }))
    expect(screen.getByText('Calendar schedule')).toBeInTheDocument()
    expect(toolbar.getByRole('button', { name: 'Calendar view' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(toolbar.getByRole('button', { name: 'Switch to grid view' }))
    expect(screen.queryByText('Calendar schedule')).not.toBeInTheDocument()
    expect(toolbar.getByRole('button', { name: 'Grid layout' })).toBeInTheDocument()
  })

  it('uses one button to cycle List, Grid, and Photos without changing the other tab view', async () => {
    const user = userEvent.setup()
    const { container } = render(<ViewHarness tab={tab} initialView="list" />)
    const toolbar = within(container.querySelector('[data-desktop-display-controls]') as HTMLElement)
    const active = screen.getByTestId(tab === 'history' ? 'history-view' : 'operational-view')
    expect(container.querySelectorAll('[data-desktop-display-controls] [data-shoot-view-toggle]')).toHaveLength(1)
    const viewButton = toolbar.getByRole('button', { name: 'Switch to grid view' })
    expect(viewButton).toHaveTextContent('Grid')
    await user.click(viewButton)
    expect(active).toHaveTextContent('grid')
    expect(toolbar.getByRole('button', { name: 'Switch to photos view' })).toBe(viewButton)
    expect(viewButton).toHaveTextContent('Photos')
    await user.click(viewButton)
    expect(active).toHaveTextContent('photos')
    expect(toolbar.getByRole('button', { name: 'Switch to list view' })).toBe(viewButton)
    expect(viewButton).toHaveTextContent('List')
    await user.click(viewButton)
    expect(active).toHaveTextContent('list')
    expect(screen.getByTestId(tab === 'history' ? 'operational-view' : 'history-view')).toHaveTextContent('map')
  })

  it.each(['{Enter}', ' '])('alternates views using %s', async (key) => {
    const user = userEvent.setup()
    const { container } = render(<ViewHarness tab={tab} />)
    const toolbar = within(container.querySelector('[data-desktop-display-controls]') as HTMLElement)
    const viewButton = toolbar.getByRole('button', { name: 'Switch to photos view' })
    act(() => viewButton.focus())
    await user.keyboard(key)
    expect(screen.getByTestId(tab === 'history' ? 'history-view' : 'operational-view')).toHaveTextContent('photos')
    expect(viewButton).toHaveFocus()
    await user.keyboard(key)
    expect(screen.getByTestId(tab === 'history' ? 'history-view' : 'operational-view')).toHaveTextContent('list')
    await user.keyboard(key)
    expect(screen.getByTestId(tab === 'history' ? 'history-view' : 'operational-view')).toHaveTextContent('grid')
  })

  it('retains compact columns across view toggles with an icon-only sort control', async () => {
    const user = userEvent.setup()
    const { container } = render(<ViewHarness tab={tab} />)
    const toolbar = within(container.querySelector('[data-desktop-display-controls]') as HTMLElement)
    const sortButton = toolbar.getByRole('button', { name: 'Sort shoots' })
    expect(sortButton).toHaveTextContent('')
    await user.click(toolbar.getByRole('button', { name: 'Grid layout' }))
    await user.click(screen.getByRole('menuitemradio', { name: '3 columns' }))
    expect(container.querySelector('.shoot-history-tabs')).toHaveAttribute('data-grid-columns', '3')
    await user.click(toolbar.getByRole('button', { name: 'Switch to photos view' }))
    expect(toolbar.getByRole('button', { name: 'Grid layout' })).toBeInTheDocument()
    await user.click(toolbar.getByRole('button', { name: 'Switch to list view' }))
    await user.click(toolbar.getByRole('button', { name: 'Switch to grid view' }))
    expect(container.querySelector('.shoot-history-tabs')).toHaveAttribute('data-grid-columns', '3')
    await user.click(sortButton)
    expect(screen.getByRole('menuitemradio', { name: 'Date: latest first' })).toBeChecked()
    expect(screen.queryByRole('menuitemradio', { name: 'Next upcoming' })).not.toBeInTheDocument()
  })
})

it('keeps Scheduled in the List and Grid cycle', async () => {
  const user = userEvent.setup()
  const { container } = render(<ViewHarness tab="scheduled" initialView="list" />)
  const toolbar = within(container.querySelector('[data-desktop-display-controls]') as HTMLElement)
  const viewButton = toolbar.getByRole('button', { name: 'Switch to grid view' })
  await user.click(viewButton)
  expect(screen.getByTestId('operational-view')).toHaveTextContent('grid')
  expect(toolbar.queryByRole('button', { name: 'Switch to photos view' })).not.toBeInTheDocument()
  expect(toolbar.getByRole('button', { name: 'Switch to list view' })).toBe(viewButton)
  await user.click(viewButton)
  expect(screen.getByTestId('operational-view')).toHaveTextContent('list')
})

describe('Shoot History ordered grid', () => {
  it('uses masonry column stacks so cards are not forced to equal height', () => {
    const { container } = render(<ShootHistoryGrid columns={3}>
      {[1, 2, 3, 4, 5].map(id => <button key={id} style={{ height: id * 30 }}>{id}</button>)}
    </ShootHistoryGrid>)
    const grid = container.querySelector('[data-shoot-history-grid]')
    expect(grid).toHaveClass('masonry-grid')
    // No equal-row CSS grid — heights pack independently via column stacks.
    expect(grid).not.toHaveStyle({ display: 'grid' })
    expect(grid).not.toHaveStyle({ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' })
    const cols = container.querySelectorAll('.masonry-grid-col')
    expect(cols).toHaveLength(3)
    // Round-robin keeps L-R tops in source order (1,2,3) while packing down each stack.
    expect([...cols[0].querySelectorAll('button')].map((button) => button.textContent)).toEqual(['1', '4'])
    expect([...cols[1].querySelectorAll('button')].map((button) => button.textContent)).toEqual(['2', '5'])
    expect([...cols[2].querySelectorAll('button')].map((button) => button.textContent)).toEqual(['3'])
    // Cards keep their intrinsic heights; the grid does not stretch them to match.
    expect([...cols[0].querySelectorAll('button')].map((button) => button.style.height)).toEqual(['30px', '120px'])
    expect([...cols[1].querySelectorAll('button')].map((button) => button.style.height)).toEqual(['60px', '150px'])
  })
})

describe('Shoot History mobile chrome', () => {
  it('uses a semibold title, moves bulk actions into the overflow menu, and docks pagination after short lists', async () => {
    const user = userEvent.setup()
    const { container } = render(<ViewHarness tab="delivered" isAdmin showPagination paginationTotal={21} />)

    const title = screen.getByRole('heading', { name: 'Shoot History' })
    expect(title.className).toMatch(/font-semibold/)
    expect(title.className).not.toMatch(/font-bold/)

    const standaloneBulk = container.querySelector('[data-desktop-bulk-actions]')
    expect(standaloneBulk).not.toBeNull()
    expect(standaloneBulk?.className).toMatch(/hidden/)

    await user.click(screen.getByRole('button', { name: 'View options' }))
    expect(screen.getByRole('menuitem', { name: 'Bulk Actions' })).toBeInTheDocument()

    const pagination = container.querySelector('[data-shoot-history-pagination]')
    expect(pagination).not.toBeNull()
    expect(pagination?.className).not.toMatch(/\bfixed\b/)
    expect(pagination?.className).not.toMatch(/\bsticky\b/)
    expect(pagination?.className).toMatch(/mt-auto/)
    expect(pagination?.className).toMatch(/5px/)

    const page = container.querySelector('.shoot-history-tabs')
    expect(page?.className).toMatch(/min-h-full/)
    expect(page?.className).toMatch(/\bflex-col\b/)
    expect(page?.className).toMatch(/flex-1/)

    const panel = pagination?.closest('[role="tabpanel"]')
    expect(panel?.className).toMatch(/flex-1/)

    const tabs = container.querySelector('.shoot-history-tabs [role="tablist"]')?.closest('.space-y-3')
    expect(tabs?.className ?? '').not.toMatch(/4\.75rem/)
    expect(tabs?.className ?? '').not.toMatch(/2\.75rem/)
  })

  it('keeps the page-size control when there is only one page of results', () => {
    const { container } = render(<ViewHarness tab="delivered" showPagination />)

    expect(container.querySelector('[data-shoot-history-pagination]')).not.toBeNull()
    expect(container.querySelector('[data-shoot-history-page-size]')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
  })

  it('shows pagination when there are two or more pages', () => {
    const { container } = render(<ViewHarness tab="delivered" showPagination paginationTotal={21} />)

    expect(container.querySelector('[data-shoot-history-pagination]')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument()
  })

  it('keeps the sticky tab and subtab rails compact', () => {
    const { container } = render(<ViewHarness tab="delivered" />)
    const sticky = container.querySelector('[data-shoot-history-sticky-tabs]')
    const all = screen.getByRole('button', { name: 'All' })
    const subRow = all.closest('.border-b')
    const mainTabs = sticky?.querySelector('[role="tablist"]')?.parentElement

    expect(sticky?.className).toMatch(/space-y-2/)
    expect(sticky?.className).not.toMatch(/space-y-1/)
    expect(sticky?.className).not.toMatch(/space-y-3/)
    expect(mainTabs?.className).toMatch(/pb-1/)
    expect(all.className).toMatch(/py-1\.5/)
    expect(all.className).not.toMatch(/(?:^|\s)py-2(?:\s|$)/)
    // Below md the sub-tabs match the h-10 (40px) status filter pills above them.
    expect(all.className).toMatch(/(?:^|\s)max-md:min-h-10(?:\s|$)/)
    expect(all.className).not.toMatch(/min-h-\[(?:34|36|39)px\]/)
    // Phone-only spacing: page top/stack gaps, no doubled flex margin under the sub-tab rail.
    const page = container.querySelector('.shoot-history-tabs')
    expect(page?.className).not.toMatch(/(?:^|\s)(?:max-md:)?(?:-mt-|pt-)/)
    expect(page?.querySelector('h1')?.parentElement?.parentElement).toHaveClass('md:pt-3')
    expect(page?.className).toMatch(/(?:^|\s)max-md:!space-y-2(?:\s|$)/)
    expect(page?.className).toMatch(/(?:^|\s)sm:space-y-6(?:\s|$)/)
    expect(sticky?.className).toMatch(/(?:^|\s)max-md:pb-2\.5(?:\s|$)/)
    expect(sticky?.parentElement?.className).toMatch(/(?:^|\s)max-md:space-y-0(?:\s|$)/)
    expect(all.className).toMatch(/(?:^|\s)max-sm:py-1(?:\s|$)/)
    expect(all.className).toMatch(/(?:^|\s)max-sm:text-xs(?:\s|$)/)
    expect(subRow?.className).toMatch(/pb-2/)
  })

  it('uses the same compact side inset as Availability', () => {
    const { container } = render(<ViewHarness tab="delivered" />)
    const page = container.querySelector('.shoot-history-tabs')
    const sticky = container.querySelector('[data-shoot-history-sticky-tabs]')

    expect(page?.className).toMatch(/(?:^|\s)px-0(?:\s|$)/)
    expect(page?.className).not.toMatch(/(?:^|\s)px-2(?:\s|$)/)
    expect(sticky?.className).not.toMatch(/-mx-2/)
    expect(sticky?.className).not.toMatch(/(?:^|\s)px-2(?:\s|$)/)
  })

  it('keeps the tab rails sticky so cards can scroll underneath', () => {
    const { container } = render(<ViewHarness tab="delivered" />)
    const sticky = container.querySelector('[data-shoot-history-sticky-tabs]')

    expect(sticky).not.toBeNull()
    expect(sticky?.className).toMatch(/\bsticky\b/)
    expect(sticky).toHaveClass('top-0')
    expect(sticky?.className).not.toMatch(/-top-/)
    expect(sticky?.className).toMatch(/(?:^|\s)pt-0\.5(?:\s|$)/)
    expect(sticky?.className).toMatch(/\bbg-background\b/)
    expect(sticky?.className).not.toMatch(/bg-background\/90/)
    expect(sticky?.className).not.toMatch(/(?:^|\s)pt-1\.5(?:\s|$)/)
    expect(sticky?.querySelector('[role="tablist"]')).not.toBeNull()
    expect(container.querySelector('.shoot-history-tabs')?.className).not.toMatch(/overflow-x-hidden/)
  })

  it('lets the active Shoot History panel grow so short lists can dock pagination', () => {
    const css = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), './shootHistoryTabs.css'), 'utf8')
    const rule = css.match(/\.shoot-history-tabs \[role="tabpanel"\]\[data-state="active"\] \{[\s\S]*?\}/)

    expect(rule?.[0]).toMatch(/flex:\s*1 0 auto/)
    expect(rule?.[0]).toMatch(/max-height:\s*none/)
    expect(rule?.[0]).toMatch(/overflow:\s*visible/)
  })
})
