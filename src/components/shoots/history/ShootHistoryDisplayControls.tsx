import { ArrowUpDown, CalendarDays, Grid3X3, Images, List } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  getShootHistorySortOptions,
  type ShootHistorySort,
} from './shootHistorySorting'
import type { AvailableTab, ShootHistoryDisplayMode } from './shootHistoryUtils'

type Props = {
  view: ShootHistoryDisplayMode
  onViewChange: (view: ShootHistoryDisplayMode) => void
  sort: ShootHistorySort
  onSortChange: (sort: ShootHistorySort) => void
  activeTab: AvailableTab
  gridColumns: 3 | 4
  onGridColumnsChange: (columns: 3 | 4) => void
  allowCalendar?: boolean
  allowPhotos?: boolean
}

const viewChoices = {
  grid: { label: 'Grid', icon: Grid3X3 },
  photos: { label: 'Photos', icon: Images },
  list: { label: 'List', icon: List },
}

export function ShootHistoryDisplayControls({
  view,
  onViewChange,
  sort,
  onSortChange,
  activeTab,
  gridColumns,
  onGridColumnsChange,
  allowCalendar = true,
  allowPhotos = true,
}: Props) {
  const isMasonryView = view === 'grid' || view === 'photos'
  const nextView = view === 'grid' && allowPhotos ? 'photos' : isMasonryView ? 'list' : 'grid'
  const { label: nextViewLabel, icon: NextViewIcon } = viewChoices[nextView]
  const viewLabel = `Switch to ${nextView} view`
  const sortOptions = getShootHistorySortOptions(activeTab)
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Sort shoots" title="Sort shoots">
            <ArrowUpDown className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>Sort</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={sort} onValueChange={value => onSortChange(value as ShootHistorySort)}>
            {sortOptions.map(option => (
              <DropdownMenuRadioItem key={option.value} value={option.value}>{option.label}</DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {isMasonryView && <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Grid layout" title="Grid layout">
            <Grid3X3 className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>Grid layout</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={String(gridColumns)} onValueChange={value => onGridColumnsChange(Number(value) as 3 | 4)}>
            <DropdownMenuRadioItem value="3">3 columns</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="4">4 columns</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>}
      {allowCalendar && <Button
        variant={view === 'calendar' ? 'secondary' : 'ghost'} size="icon"
        aria-label="Calendar view" title="Calendar view" aria-pressed={view === 'calendar'}
        onClick={() => onViewChange('calendar')}
      >
        <CalendarDays className="h-4 w-4" />
      </Button>}
      <Button
        variant={view === 'map' || view === 'calendar' ? 'ghost' : 'secondary'} size="sm" className="w-[5.75rem] shrink-0 gap-2"
        aria-label={viewLabel} title={viewLabel} data-shoot-view-toggle={view}
        onClick={() => onViewChange(nextView)}
      >
        <NextViewIcon className="h-4 w-4" aria-hidden="true" />
        {nextViewLabel}
      </Button>
    </>
  )
}
