import { useRef, useState } from 'react'
import { ChevronDown, ChevronRight, X } from 'lucide-react'
import { Drawer as DrawerPrimitive } from 'vaul'
import { Button } from '@/components/ui/button'
import { Drawer, DrawerClose, DrawerDescription, DrawerOverlay, DrawerPortal, DrawerTitle } from '@/components/ui/drawer'
import { cn } from '@/lib/utils'
import { MlsPublishResponse, MlsPublishStatus, type MlsQueueRecord } from './MlsQueueRecord'

function splitQueueAddress(address: string) {
  // The queue appends city and state to the street, which may itself contain commas.
  const parts = (address || '').split(',').map(part => part.trim())
  if (parts.length < 3) return { street: address?.trim() || 'Address unavailable', locality: '' }
  const locality = parts.splice(-2).filter(Boolean).join(', ')
  return { street: parts.join(', ') || 'Address unavailable', locality }
}

interface Props {
  items: MlsQueueRecord[]
  compact: boolean
  retryingId: number | null
  onRetry: (id: number) => void
}

export function ShootHistoryMlsQueueList({ items, compact, retryingId, onRetry }: Props) {
  const [selected, setSelected] = useState<MlsQueueRecord | null>(null)
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const address = selected && splitQueueAddress(selected.address)

  return (
    <Drawer open={open} onOpenChange={setOpen} shouldScaleBackground={false} autoFocus>
      <ul aria-label="MLS queue" className="divide-y divide-border border-b">
        {items.map(item => {
          const { street, locality } = splitQueueAddress(item.address)
          return (
            <li key={item.id}>
              <button
                type="button"
                aria-haspopup="dialog"
                className={cn('flex w-full items-center gap-2 rounded-sm px-1 text-left hover:bg-muted/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring', compact ? 'py-2.5' : 'py-4')}
                onClick={event => {
                  trigger.current = event.currentTarget
                  setSelected(item)
                  setOpen(true)
                }}
              >
                <span className="min-w-0 flex-1">
                  <span className={cn('block break-words font-semibold leading-snug tracking-tight', compact ? 'text-base' : 'text-lg')}>{street}</span>
                  {locality && <span className="block break-words text-sm text-muted-foreground">{locality}</span>}
                  {!compact && (
                    <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span className="font-semibold tabular-nums">#{item.id}</span>
                      <span className="min-w-0 break-all text-muted-foreground">MLS ID {item.mls_id || '—'}</span>
                      <MlsPublishStatus status={item.status} />
                    </span>
                  )}
                </span>
                {compact && (
                  <span className="flex max-w-[40%] flex-col items-end gap-1">
                    <span className="text-xs font-semibold tabular-nums">#{item.id}</span>
                    <MlsPublishStatus status={item.status} />
                  </span>
                )}
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              </button>
            </li>
          )
        })}
      </ul>
      {selected && address && (
        <DrawerPortal>
          <DrawerOverlay className="bg-black/55" />
          <DrawerPrimitive.Content
            className="fixed inset-x-0 bottom-0 z-[71] mx-auto flex max-h-[88dvh] max-w-2xl flex-col overflow-hidden rounded-t-[28px] border bg-background text-foreground shadow-2xl outline-none dark:border-slate-600 dark:bg-gradient-to-b dark:from-slate-800 dark:to-slate-900"
            onCloseAutoFocus={event => { event.preventDefault(); trigger.current?.focus({ preventScroll: true }) }}
          >
            <div aria-hidden="true" className="mx-auto my-3 h-1 w-12 shrink-0 rounded-full bg-muted-foreground/65" />
            <div className="min-h-0 overflow-y-auto overscroll-contain px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <div className="flex min-h-10 items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-semibold text-muted-foreground">
                  <span>Shoot #{selected.id}</span>
                  <MlsPublishStatus status={selected.status} />
                </div>
                <DrawerClose asChild>
                  <Button type="button" size="icon" variant="ghost" aria-label="Close shoot details" className="-mr-2 size-11 shrink-0"><X className="size-5" /></Button>
                </DrawerClose>
              </div>
              <DrawerTitle className="mt-1 break-words text-2xl font-semibold leading-tight">{address.street}</DrawerTitle>
              <DrawerDescription className={cn('mt-1 break-words text-base text-muted-foreground', !address.locality && 'sr-only')}>
                {address.locality || 'Shoot details'}
              </DrawerDescription>
              <dl className="mt-5 divide-y divide-border border-y text-sm">
                <div className="grid grid-cols-[38%_minmax(0,1fr)] gap-2 py-3.5"><dt className="text-muted-foreground">Client</dt><dd className="break-words">{selected.client || '—'}</dd></div>
                <div className="grid grid-cols-[38%_minmax(0,1fr)] gap-2 py-3.5"><dt className="text-muted-foreground">MLS ID</dt><dd className="break-all">{selected.mls_id || '—'}</dd></div>
              </dl>
              <details key={selected.id} className="group mt-1 text-sm">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 font-medium [&::-webkit-details-marker]:hidden">
                  Publish Details<ChevronDown aria-hidden="true" className="size-4 text-muted-foreground group-open:rotate-180" />
                </summary>
                <dl className="mb-3 grid grid-cols-[38%_minmax(0,1fr)] gap-2">
                  <dt className="text-muted-foreground">Photographer</dt><dd className="break-words">{selected.photographer || '—'}</dd>
                  <dt className="text-muted-foreground">Last Published</dt><dd>{selected.last_published ? new Date(selected.last_published).toLocaleString() : 'Never'}</dd>
                </dl>
                <MlsPublishResponse item={selected} />
              </details>
              {selected.status === 'error' && (
                <Button type="button" variant="outline" className="mt-2 w-full" disabled={retryingId === selected.id} onClick={() => onRetry(selected.id)}>
                  {retryingId === selected.id ? 'Retrying...' : 'Retry'}
                </Button>
              )}
            </div>
          </DrawerPrimitive.Content>
        </DrawerPortal>
      )}
    </Drawer>
  )
}
