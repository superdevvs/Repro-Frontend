import { InlineSpinner } from '@/components/ui/inline-spinner'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { ShootHistoryGrid } from './ShootHistoryGrid'
import type { AvailableTab, ShootHistoryDisplayMode } from './shootHistoryUtils'

type LoadingPanelProps = {
  view?: ShootHistoryDisplayMode
  tab?: AvailableTab
  columns?: number
  compact?: boolean
}

function ShootListSkeleton({ hasThumbnail }: { hasThumbnail: boolean }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      <div className="flex items-center gap-3">
        <Skeleton className="h-4 w-36 shrink-0" />
        <div className="h-px flex-1 bg-border/60" />
      </div>
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className={cn('flex gap-3 rounded-xl border border-border/70 bg-card p-3 sm:gap-4 sm:p-4',
          !hasThumbnail && 'flex-col sm:flex-row')}>
          {hasThumbnail ? (
            <Skeleton className="h-[115px] min-h-[100px] w-32 shrink-0 rounded-lg sm:h-auto sm:w-48 min-[1180px]:w-56" />
          ) : (
            <div className="flex w-32 shrink-0 items-start gap-2 pt-0.5 sm:flex-col">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-3 w-12" />
            </div>
          )}
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-3/4 max-w-56" />
                <Skeleton className="h-3 w-1/2 max-w-32" />
              </div>
              <Skeleton className="hidden h-5 w-20 shrink-0 rounded-full sm:block" />
            </div>
            <div className="flex flex-wrap gap-2">
              <Skeleton className="h-5 w-16 rounded-full" />
              <Skeleton className="h-5 w-12 rounded-full sm:w-24" />
            </div>
            <Skeleton className="h-3 w-2/3 max-w-52" />
          </div>
          <Skeleton className="hidden h-7 w-7 shrink-0 rounded-lg sm:block" />
        </div>
      ))}
    </div>
  )
}

function ShootGridSkeleton({ columns, style }: { columns: number; style: 'details' | 'standard' | 'compact' | 'photos' }) {
  const photoOnly = style === 'photos'
  const relativeCoverHeight = photoOnly ? 'min(11.375rem, 74cqw)' : style === 'compact' ? 'min(50cqw, 190px)' : undefined
  return (
    <div aria-hidden="true">
      <ShootHistoryGrid columns={columns}>
        {Array.from({ length: columns * 2 }, (_, index) => (
          <div
            key={index}
            className="relative min-w-0 overflow-hidden rounded-xl border border-border/70 bg-card"
            style={relativeCoverHeight ? { containerType: 'inline-size' } : undefined}
          >
            {style !== 'details' && (
              <Skeleton className="h-64 w-full rounded-none" style={relativeCoverHeight ? { height: relativeCoverHeight } : undefined} />
            )}
            <div className={cn('space-y-3', photoOnly ? 'absolute inset-x-0 bottom-0 p-4' : style === 'compact' ? 'p-3' : 'p-4')}>
              <div className="flex items-center justify-between gap-3">
                <Skeleton className={cn('h-4 w-3/5', photoOnly && 'bg-background/80')} />
                <Skeleton className={cn('h-5 w-16 shrink-0 rounded-full', photoOnly && 'bg-background/80')} />
              </div>
              <Skeleton className={cn('h-3 w-1/3', photoOnly && 'bg-background/70')} />
              {!photoOnly && (
                <div className="flex gap-2 border-t border-border/50 pt-3">
                  <Skeleton className="h-5 w-20 rounded-full" />
                  <Skeleton className="h-5 w-14 rounded-full" />
                </div>
              )}
            </div>
          </div>
        ))}
      </ShootHistoryGrid>
    </div>
  )
}

export function ShootHistoryLoadingPanel({ view, tab, columns = 1, compact = false }: LoadingPanelProps) {
  const hasCover = tab !== 'scheduled' && tab !== 'hold' && tab !== 'history'
  return (
    <div role="status" data-shoot-history-loading={view ?? 'summary'}>
      <span className="sr-only">Loading shoot history…</span>
      {view === 'list' ? (
        <ShootListSkeleton hasThumbnail={hasCover} />
      ) : view === 'grid' || view === 'photos' ? (
        <ShootGridSkeleton columns={columns} style={view === 'photos' ? 'photos' : hasCover ? (compact ? 'compact' : 'standard') : 'details'} />
      ) : (
        <div aria-hidden="true" className="flex min-h-[320px] items-center justify-center rounded-2xl border border-border/60 bg-card/80 p-8">
          <div className="flex items-center gap-2 rounded-full bg-muted px-4 py-2 text-sm font-medium">
            <InlineSpinner className="h-4 w-4" /> Loading shoot history…
          </div>
        </div>
      )}
    </div>
  )
}
