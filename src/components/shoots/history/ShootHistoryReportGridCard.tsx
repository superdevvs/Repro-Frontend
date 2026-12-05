import { Calendar as CalendarIcon, CheckCircle2, Trash2 } from 'lucide-react'

import { DeliverySpotlight } from '@/components/dashboard/v2/DeliverySpotlight'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { DropdownMenuItem, DropdownMenuLabel } from '@/components/ui/dropdown-menu'
import { useShootCardPhoto } from '@/hooks/useShootCardPhoto'
import type { ShootHistoryRecord } from '@/types/shoots'
import { getShootDisplayStatus } from '@/utils/activeShootWork'
import { formatTimeForDisplay } from '@/utils/availabilityUtils'
import { formatServiceCount, groupServiceItems } from '@/utils/groupServiceItems'
import { selectShootCardHeroUrls, type ShootCardHeroSource } from '@/utils/shootCardHero'
import { formatWorkflowStatus } from '@/utils/status'
import { ShootHistoryPhotoCard } from './ShootHistoryPhotoCard'
import { captureShootOverviewOrigin, type ShootOverviewOrigin } from '../modal/shootOverviewOrigin'
import { getShootHistoryPhotoLocation, ShootHistoryPhotoDetails } from './ShootHistoryPhotoDetails'
import { formatCurrency, getShootStatusBadgeClass } from './shootHistoryUtils'

type ShootHistoryRecordWithMedia = ShootHistoryRecord & ShootCardHeroSource & { hero_image?: string | null }

type ShootHistoryReportGridCardProps = {
  record: ShootHistoryRecord
  showClientDetails: boolean
  showQuote: boolean
  showEditingNotes: boolean
  onSelect: (record: ShootHistoryRecord, photoOrigin?: ShootOverviewOrigin) => void
  onDelete?: (record: ShootHistoryRecord) => void
  formatDate: (value?: string | null) => string
  photoGrid?: boolean
}

const photoFallbackStatuses = new Set([
  'requested', 'scheduled', 'booked', 'raw_upload_pending', 'awaiting_date', 'cancelled', 'canceled', 'declined',
])

export function ShootHistoryReportGridCard({
  record, showClientDetails, showQuote, showEditingNotes, onSelect, onDelete, formatDate, photoGrid = true,
}: ShootHistoryReportGridCardProps) {
  const { hero_image, heroImage, previewImages, preview_images } = record as ShootHistoryRecordWithMedia
  const status = (record.status ?? '').trim().toLowerCase()
  const showPhotoCard = photoGrid && !photoFallbackStatuses.has(status)
  const photoCandidates = showPhotoCard
    ? selectShootCardHeroUrls({ heroImage: heroImage || hero_image, previewImages, preview_images })
    : []
  const { image, onImageError } = useShootCardPhoto(photoCandidates)
  const clientName = showClientDetails ? (record.client?.name ?? 'Unknown Client') : 'Shoot'
  const fullAddress = record.address?.full || 'No address'
  const openOverview = (trigger: HTMLElement) => onSelect(record, captureShootOverviewOrigin(trigger))
  const dateLabel = formatDate(record.scheduledDate)
  const quoteLabel = showQuote && record.financials ? formatCurrency(record.financials.totalQuote) : null
  const deleteButton = onDelete && record.id ? (
    <Button
      size="sm"
      variant="destructive"
      className="h-7 w-7 p-0 bg-red-500 hover:bg-red-600"
      onClick={(event) => {
        event.stopPropagation()
        onDelete(record)
      }}
      title="Delete"
    >
      <Trash2 className="h-3.5 w-3.5" />
    </Button>
  ) : null
  const completed = record.completedDate ? (
    <div className="flex items-center gap-2">
      <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
      <span>Completed: {formatDate(record.completedDate)}</span>
    </div>
  ) : null
  const quote = quoteLabel ? (
    <div className="flex items-center justify-between pt-2 border-t">
      <span className="text-muted-foreground">Total:</span>
      <span className="font-semibold">{quoteLabel}</span>
    </div>
  ) : null

  if (!showPhotoCard) return (
    <Card
      data-shoot-id={record.id}
      role="group"
      aria-label={`Open shoot for ${fullAddress}`}
      className="overflow-hidden border hover:border-primary/40 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-ring"
      tabIndex={0}
      onClick={(event) => openOverview(event.currentTarget)}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return
        event.preventDefault()
        openOverview(event.currentTarget)
      }}
    >
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="text-lg">{clientName}</CardTitle>
            <CardDescription>{fullAddress}</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className={`capitalize ${getShootStatusBadgeClass(record.status)}`}>
              {record.status}
            </Badge>
            {deleteButton}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <div className="flex items-center gap-2">
          <CalendarIcon className="h-4 w-4 text-muted-foreground" />
          <span>{dateLabel}</span>
        </div>
        {completed}
        {quote}
      </CardContent>
    </Card>
  )

  const address = record.address?.street || fullAddress
  const timeLabel = record.time && record.time !== 'TBD' ? formatTimeForDisplay(record.time) : undefined
  const photographerName = record.photographer?.name
  const statusLabel = formatWorkflowStatus(getShootDisplayStatus(record), 'Shoot')
  const statusTone = statusLabel === 'Delivered' ? 'delivered' : statusLabel === 'On Hold' ? 'hold' : 'progress'
  const services = groupServiceItems(record.services ?? [], name => name)
    .map(group => formatServiceCount(group.label, group.count))
  const editingNotes = showEditingNotes ? (record.notes?.editingNotes || record.notes?.editing) : undefined
  const photoActions = quoteLabel || (onDelete && record.id) ? (
    <>
      {quoteLabel && <DropdownMenuLabel>Total: {quoteLabel}</DropdownMenuLabel>}
      {onDelete && record.id ? (
        <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => onDelete(record)}>
          <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" /> Delete Shoot
        </DropdownMenuItem>
      ) : null}
    </>
  ) : undefined

  return (
    <ShootHistoryPhotoCard
      shootId={record.id}
      imageUrl={image}
      cover={<DeliverySpotlight services={services.map(label => ({ label, type: 'service' }))} layout="cover" />}
      address={address}
      dateLabel={dateLabel}
      timeLabel={timeLabel}
      photographerName={photographerName}
      statusLabel={statusLabel}
      statusTone={statusTone}
      notes={editingNotes}
      actions={photoActions}
      onOpenShoot={(photoOrigin) => onSelect(record, photoOrigin)}
      onImageError={onImageError}
    >
      <ShootHistoryPhotoDetails
        shootId={record.id}
        address={address}
        location={record.address ? getShootHistoryPhotoLocation(record.address) : undefined}
        dateLabel={dateLabel}
        timeLabel={timeLabel}
        services={services}
        photographerName={photographerName}
        client={showClientDetails ? clientName : undefined}
        indicators={record.completedDate ? <p className="text-[11px] text-muted-foreground">Completed {formatDate(record.completedDate)}</p> : undefined}
      />
    </ShootHistoryPhotoCard>
  )
}
