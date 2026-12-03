import type { ReactNode } from 'react'
import { CalendarDays } from 'lucide-react'

import { HoverCopyValue } from '@/components/shoots/HoverCopyValue'
import { Badge } from '@/components/ui/badge'
import type { ShootData } from '@/types/shoots'
import { getStateFullName } from '@/utils/stateUtils'

type ShootHistoryPhotoDetailsProps = {
  shootId: string | number
  address: string
  location?: string
  dateLabel?: string | null
  timeLabel?: string | null
  services: readonly string[]
  photographerName?: string | null
  client?: ReactNode
  indicators?: ReactNode
  children?: ReactNode
}

export function getShootHistoryPhotoLocation({ city, state, zip }: Pick<ShootData['location'], 'city' | 'state' | 'zip'>) {
  const region = [getStateFullName(state), zip].filter(Boolean).join(' ')
  return [city, region].filter(Boolean).join(', ')
}

export function ShootHistoryPhotoDetails({
  shootId, address, location, dateLabel, timeLabel, services, photographerName, client, indicators, children,
}: ShootHistoryPhotoDetailsProps) {
  const entries = Array.from(new Set(services.filter(Boolean)))
  const dateAndTime = [dateLabel, timeLabel].filter(Boolean).join(' · ')
  const lastWordStart = location ? location.lastIndexOf(' ') + 1 : 0

  return (
    <div className="space-y-2.5 px-[var(--shoot-photo-gutter)] py-3">
      <div className="min-w-0 space-y-0.5">
        <HoverCopyValue as="h3" label="address" value={address} textClassName="break-words text-lg font-semibold leading-tight tracking-tight" />
        <p className="break-words text-xs text-muted-foreground">
          {location?.slice(0, lastWordStart)}
          <span className="inline-block whitespace-nowrap">
            {location?.slice(lastWordStart)}
            {location && ' '}
            <span className="text-[0.9em] font-semibold tabular-nums">
              <span className="sr-only">Shoot ID </span>#{shootId}
            </span>
          </span>
        </p>
      </div>

      {dateAndTime && (
        <div className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <CalendarDays aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
          <span>{dateAndTime}</span>
        </div>
      )}

      {entries.length > 0 && (
        <ul className="flex flex-wrap gap-1" aria-label="Services">
          {entries.map(service => (
            <li key={service} className="max-w-full">
              <Badge variant="secondary" className="max-w-full break-words rounded-full border-primary/20 bg-primary/10 px-2 py-0.5 text-[0.6875rem] font-medium text-primary">
                {service}
              </Badge>
            </li>
          ))}
        </ul>
      )}

      {(client || photographerName) && (
        <dl className="flex justify-between gap-3 text-xs">
          {client && (
            <div className="min-w-0">
              <dt className="text-[0.6875rem] text-muted-foreground">Client</dt>
              <dd className="font-semibold">{client}</dd>
            </div>
          )}
          {photographerName && (
            <div className="ml-auto min-w-0 text-right">
              <dt className="text-[0.6875rem] text-muted-foreground">Photographer</dt>
              <dd className="break-words font-semibold">{photographerName}</dd>
            </div>
          )}
        </dl>
      )}

      {indicators}
      {children && <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-2">{children}</div>}
    </div>
  )
}
