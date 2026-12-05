import { canSendShootToEditing } from '@/utils/shootEditingEligibility';
import { getShootPhotographerDisplayName } from '@/utils/shootPhotographerAssignments';
import { getShootDetailsServiceNames } from '@/components/shoots/details/shootDetailsPresentation';
import React, { memo, useState } from 'react'
import axios from 'axios'
import { DeliverySpotlight } from '@/components/dashboard/v2/DeliverySpotlight'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { API_BASE_URL } from '@/config/env'
import { useTheme } from '@/hooks/useTheme'
import { useToast } from '@/hooks/use-toast'
import { useShootCardPhoto } from '@/hooks/useShootCardPhoto'
import { useUserPreferences } from '@/contexts/UserPreferencesContext'
import { formatTimeForDisplay } from '@/utils/availabilityUtils'
import { getStateFullName } from '@/utils/stateUtils'
import { formatWorkflowStatus } from '@/utils/status'
import { getCheckoutLaunchToastCopy, openCheckoutLink } from '@/utils/checkoutLaunch'
import { normalizeShootPaymentSummary } from '@/utils/shootPaymentSummary'
import { ShootPaymentBadge } from '@/components/shoots/ShootPaymentBadge'
import { ShootActionRequestBadges } from '@/components/shoots/ShootActionRequests'
import { HoverCopyValue } from '@/components/shoots/HoverCopyValue'
import { getVisibleClientContact } from '@/utils/clientContactVisibility'
import { selectShootCardHeroUrls } from '@/utils/shootCardHero'
import { getEditingNotes, formatCurrency, getShootPlaceholderSrc, resolveShootThumbnail } from './shootHistoryUtils'
import { ShootHistoryPhotoCard } from './ShootHistoryPhotoCard'
import { captureShootOverviewOrigin, type ShootOverviewOrigin } from '../modal/shootOverviewOrigin'
import { getShootHistoryPhotoLocation, ShootHistoryPhotoDetails } from './ShootHistoryPhotoDetails'
import { AlertCircle, Calendar as CalendarIcon, Camera, Check, CheckCircle2, Clock, CreditCard, DollarSign, Download, Edit, FileText, Image, Layers, PauseCircle, Send, Trash2, User, X, XCircle } from 'lucide-react';
import { InlineSpinner as Loader2 } from '@/components/ui/inline-spinner';
import { ShootData } from '@/types/shoots'
// Payment Button Component for Super Admin
const PaymentButton = ({ shoot, onViewInvoice }: { shoot: ShootData; onViewInvoice?: (shoot: ShootData) => void }) => {
  const { toast } = useToast()
  const [loading, setLoading] = useState(false)

  const handleInvoice = () => {
    if (onViewInvoice) {
      onViewInvoice(shoot)
    }
  }

  const handlePayment = async () => {
    setLoading(true)
    try {
      const token = localStorage.getItem('authToken') || localStorage.getItem('token')
      const response = await axios.post(
        `${API_BASE_URL}/api/shoots/${shoot.id}/create-checkout-link`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }
      )

      if (response.data?.checkoutUrl) {
        const launchMode = openCheckoutLink(response.data.checkoutUrl)
        toast(getCheckoutLaunchToastCopy(launchMode))
      }
    } catch (error) {
      const message = axios.isAxiosError<{ error?: string }>(error) ? error.response?.data?.error : undefined
      toast({
        title: 'Error',
        description: message || 'Failed to create payment link',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-8 gap-1.5"
          onClick={(e) => e.stopPropagation()}
          disabled={loading}
        >
          <DollarSign className="h-3.5 w-3.5" />
          {loading ? <Loader2 aria-hidden="true" className="h-3.5 w-3.5" /> : 'Payment'}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem onClick={handleInvoice}>
          <FileText className="h-4 w-4 mr-2" />
          Invoice
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handlePayment}>
          <CreditCard className="h-4 w-4 mr-2" />
          Pay
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// Status configuration for visual consistency
const statusConfig: Record<string, { icon: React.ElementType; color: string; bgColor: string }> = {
  requested: { icon: AlertCircle, color: 'text-slate-600', bgColor: 'bg-slate-50 border-slate-200' },
  scheduled: { icon: CalendarIcon, color: 'text-blue-600', bgColor: 'bg-blue-50 border-blue-200' },
  booked: { icon: CalendarIcon, color: 'text-blue-600', bgColor: 'bg-blue-50 border-blue-200' },
  in_progress: { icon: Camera, color: 'text-amber-600', bgColor: 'bg-amber-50 border-amber-200' },
  in_field: { icon: Camera, color: 'text-amber-600', bgColor: 'bg-amber-50 border-amber-200' },
  editing: { icon: Image, color: 'text-purple-600', bgColor: 'bg-purple-50 border-purple-200' },
  ready_for_review: { icon: CheckCircle2, color: 'text-indigo-600', bgColor: 'bg-indigo-50 border-indigo-200' },
  pending_review: { icon: AlertCircle, color: 'text-yellow-600', bgColor: 'bg-yellow-50 border-yellow-200' },
  rescheduled: { icon: Clock, color: 'text-orange-600', bgColor: 'bg-orange-50 border-orange-200' },
  completed: { icon: CheckCircle2, color: 'text-emerald-600', bgColor: 'bg-emerald-50 border-emerald-200' },
  ready: { icon: CheckCircle2, color: 'text-emerald-600', bgColor: 'bg-emerald-50 border-emerald-200' },
  on_hold: { icon: PauseCircle, color: 'text-orange-600', bgColor: 'bg-orange-50 border-orange-200' },
  hold_on: { icon: PauseCircle, color: 'text-orange-600', bgColor: 'bg-orange-50 border-orange-200' },
  cancelled: { icon: XCircle, color: '!text-red-500 dark:!text-red-400', bgColor: 'bg-red-500/10 !border-red-500 dark:!border-red-400' },
  canceled: { icon: XCircle, color: '!text-red-500 dark:!text-red-400', bgColor: 'bg-red-500/10 !border-red-500 dark:!border-red-400' },
  awaiting_date: { icon: AlertCircle, color: 'text-orange-600', bgColor: 'bg-orange-50 border-orange-200' },
  payment_pending: { icon: DollarSign, color: 'text-red-600', bgColor: 'bg-red-50 border-red-200' },
}

const holdStatusAliasMap: Record<string, string> = {
  admin_verified: 'delivered',
  booked: 'scheduled',
  completed: 'uploaded',
  delivered_to_client: 'delivered',
  editing_complete: 'editing',
  editing_issue: 'editing',
  editing_uploaded: 'editing',
  hold_on: 'on_hold',
  in_progress: 'uploaded',
  pending_review: 'editing',
  photos_uploaded: 'uploaded',
  qc: 'editing',
  raw_issue: 'uploaded',
  raw_upload_pending: 'scheduled',
  raw_uploaded: 'uploaded',
  ready_for_client: 'delivered',
  ready_for_review: 'editing',
  review: 'editing',
}

export const HoldOnShootCard = ({
  shoot,
  onSelect,
  isSuperAdmin = false,
  isAdmin = false,
  isClient = false,
  isEditingManager = false,
  isEditor = false,
  showPaymentStatus = false,
  onDelete,
  onViewInvoice,
  onPayNow,
  onSendToEditing,
  shouldHideClientDetails = false,
  viewerRole,
  compact = false,
  photoGrid = false,
}: {
  shoot: ShootData
  onSelect: (shoot: ShootData, photoOrigin?: ShootOverviewOrigin) => void
  isSuperAdmin?: boolean
  isAdmin?: boolean
  isClient?: boolean
  isEditingManager?: boolean
  isEditor?: boolean
  showPaymentStatus?: boolean
  onDelete?: (shoot: ShootData) => void
  onViewInvoice?: (shoot: ShootData) => void
  onPayNow?: (shoot: ShootData) => void
  onSendToEditing?: (shoot: ShootData) => void
  shouldHideClientDetails?: boolean
  viewerRole?: string
  compact?: boolean
  photoGrid?: boolean
}) => {
  const { formatDate: formatDatePref } = useUserPreferences()
  // Route shoot-time display through the shared Time_Formatter so canonical
  // values (HH:mm and HH:mm:ss, e.g. 07:00:00) render as 12-hour text (7:00 AM).
  const formatTime = formatTimeForDisplay
  const formatDisplayDateLocal = (value?: string | null) => {
    if (!value) return '—'
    try { return formatDatePref(value) } catch { return value ?? '—' }
  }
  const rawShootStatus = String(shoot.workflowStatus ?? shoot.status ?? '').trim().toLowerCase()
  const visibleClient = getVisibleClientContact({
    client: shoot.client,
    role: viewerRole,
    shoot,
    shouldHideClientDetails,
  })
  const isCancelledStatus = rawShootStatus === 'cancelled' || rawShootStatus === 'canceled'
  const rawHoldStatus = isCancelledStatus
    ? rawShootStatus
    : String(shoot.holdStatus ?? rawShootStatus).trim().toLowerCase()
  const normalizedHoldStatus = holdStatusAliasMap[rawHoldStatus] ?? rawHoldStatus
  const holdStatusKey = normalizedHoldStatus && normalizedHoldStatus !== 'on_hold'
    ? normalizedHoldStatus
    : 'on_hold'
  const holdStatusConfig = statusConfig[holdStatusKey] ?? statusConfig.on_hold
  const HoldStatusIcon = holdStatusConfig.icon
  const holdStatusLabel = formatWorkflowStatus(holdStatusKey, 'On Hold')
  const displayDate = shoot.scheduledDate ? formatDisplayDateLocal(shoot.scheduledDate) : 'Date not assigned'
  const displayTime = shoot.time && shoot.time !== 'TBD' ? formatTime(shoot.time) : 'Awaiting confirmation'
  const editingNotes = getEditingNotes(shoot.notes)
  const canShowEditingNotes = Boolean(editingNotes) && (isSuperAdmin || isAdmin || isEditingManager || isEditor)
  const canSendToEditing = Boolean(onSendToEditing) && canSendShootToEditing(shoot, viewerRole)
  const paymentSummary = normalizeShootPaymentSummary(shoot)
  // Parent passes the same History gate (admin/superadmin/client/salesRep).
  const canShowPaymentStatus = Boolean(showPaymentStatus)
  const clientHasPendingPayment = isClient && paymentSummary.balance > 0.01 && paymentSummary.paymentStatus !== 'paid'
  const canPayNow = clientHasPendingPayment && Boolean(onPayNow)
  const canDelete = (isAdmin || isSuperAdmin) && Boolean(onDelete)
  const services = getShootDetailsServiceNames(shoot)
  const assignedPhotographer = getShootPhotographerDisplayName(shoot)
  const photographerName = !isEditor && assignedPhotographer !== 'Unassigned' ? assignedPhotographer : null
  const showPhotoCard = photoGrid && !isCancelledStatus && rawShootStatus !== 'requested'
    && !['cancelled', 'canceled', 'requested', 'scheduled', 'awaiting_date'].includes(holdStatusKey)
  const { image: heroImage, onImageError } = useShootCardPhoto(showPhotoCard ? [
    resolveShootThumbnail(shoot, 'thumb'), ...selectShootCardHeroUrls(shoot),
  ] : [])
  const paymentBadge = canShowPaymentStatus ? (
    <ShootPaymentBadge shoot={shoot} size="sm" className="h-6 shrink-0 rounded-full leading-none" />
  ) : null

  const renderActions = () => {
    if (!canSendToEditing && !onViewInvoice && !canPayNow && !canDelete) return null

    const secondaryActionClass = 'h-8 gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity'
    return (
      <>
        {canSendToEditing && (
          <Button
            size="sm"
            variant="outline"
            className={cn(secondaryActionClass, 'border-purple-300 text-purple-700 hover:bg-purple-50')}
            onClick={(e) => {
              e.stopPropagation()
              onSendToEditing?.(shoot)
            }}
            title="Send to Editing"
          >
            <Send className="h-3.5 w-3.5" />
          </Button>
        )}
        {onViewInvoice && (
          <Button
            size="sm"
            variant="outline"
            className={secondaryActionClass}
            onClick={(e) => {
              e.stopPropagation()
              onViewInvoice(shoot)
            }}
            title="View Invoice"
          >
            <FileText className="h-3.5 w-3.5" />
          </Button>
        )}
        {canPayNow && (
          <Button
            size="sm"
            className="h-8 gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
            onClick={(e) => {
              e.stopPropagation()
              onPayNow?.(shoot)
            }}
            title="Pay now"
          >
            <CreditCard className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Pay ${paymentSummary.balance.toFixed(2)}</span>
          </Button>
        )}
        {canDelete && (
          <Button
            size="sm"
            variant="destructive"
            className={cn(secondaryActionClass, 'bg-red-500 hover:bg-red-600')}
            onClick={(e) => {
              e.stopPropagation()
              onDelete?.(shoot)
            }}
            aria-label="Delete Shoot"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        )}
      </>
    )
  }

  if (!showPhotoCard) return (
    <Card
      data-shoot-id={shoot.id}
      role="group"
      aria-label={`Open shoot for ${shoot.location.address || shoot.location.fullAddress}`}
      tabIndex={0}
      className={cn('cursor-pointer border border-border/70 hover:border-primary/50 hover:shadow-lg transition-all bg-card/50 backdrop-blur-sm group focus-visible:ring-2 focus-visible:ring-ring', compact && 'shoot-glass-card')}
      onClick={(event) => onSelect(shoot, captureShootOverviewOrigin(event.currentTarget))}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return
        event.preventDefault()
        event.currentTarget.click()
      }}
    >
      <div className={compact ? 'shoot-glass-panel' : undefined}>
      <div className={compact ? 'p-3' : 'p-5'}>
        <div className={cn('flex items-start justify-between gap-4', compact ? 'mb-2' : 'mb-4')}>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <ShootActionRequestBadges shoot={shoot} />
              <Badge className={cn(holdStatusConfig.bgColor, holdStatusConfig.color)}>
                <HoldStatusIcon className="h-3.5 w-3.5 mr-1" />
                {holdStatusLabel}
              </Badge>
              {paymentBadge}
            </div>
            <HoverCopyValue
              as="h3"
              value={shoot.location.fullAddress}
              label="address"
              textClassName="font-bold text-lg leading-tight text-primary"
            />
          </div>
          {renderActions()}
        </div>

        <div className="space-y-3 text-sm">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <CalendarIcon className="h-4 w-4 text-muted-foreground" />
              <span className={!shoot.scheduledDate ? 'text-orange-600 font-medium' : ''}>{displayDate}</span>
            </div>
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-muted-foreground" />
              <span className={shoot.time === 'TBD' ? 'text-orange-600 font-medium' : ''}>{displayTime}</span>
            </div>
          </div>

          <div className="flex items-center gap-6">
            {visibleClient.canShowName && (
              <div className="flex items-center gap-2 min-w-0">
                <User className="h-4 w-4 text-muted-foreground" />
                <HoverCopyValue as="span" value={visibleClient.name} label="client name" />
              </div>
            )}
            {photographerName && (
              <div className="flex items-center gap-2">
                <Camera className="h-4 w-4 text-muted-foreground" />
                <span>{photographerName}</span>
              </div>
            )}
          </div>

          {/* Services - Prominent - Always show */}
          <div className="space-y-2 pt-2 border-t border-border/50">
            <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              <Layers className="h-3.5 w-3.5" />
              <span>Services</span>
            </div>
            {services.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {services.map((service, index) => (
                  <Badge
                    key={index}
                    variant="secondary"
                    className="bg-gray-100 text-gray-600 hover:bg-gray-200 border-gray-200 dark:bg-primary/10 dark:text-primary dark:hover:bg-primary/20 dark:border-primary/20 font-medium px-3 py-1 text-sm rounded-md border"
                  >
                    {service}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground/70 italic">No services assigned</p>
            )}
          </div>

        </div>
      </div>
      {/* Editing Notes - full-width bottom banner */}
      {canShowEditingNotes && editingNotes && (
        <div className="bg-gray-100 dark:bg-purple-900/30 px-3 sm:px-4 py-1.5 text-xs flex items-center gap-2 border-t border-gray-200 dark:border-purple-700/30 rounded-b-lg">
          <span className="text-gray-700 dark:text-purple-400 font-medium">Editing notes :</span>
          <span className="text-gray-600 dark:text-purple-300 truncate">{editingNotes}</span>
        </div>
      )}
      </div>
    </Card>
  )

  const address = shoot.location.address || shoot.location.fullAddress
  const photoCount = shoot.editedPhotoCount || shoot.media?.images?.length || shoot.rawPhotoCount
  const photoActions = canSendToEditing || onViewInvoice || canPayNow || canDelete ? (
    <>
      {canSendToEditing && (
        <DropdownMenuItem onSelect={() => onSendToEditing?.(shoot)}>
          <Send className="mr-2 h-4 w-4" aria-hidden="true" /> Send to Editing
        </DropdownMenuItem>
      )}
      {onViewInvoice && (
        <DropdownMenuItem onSelect={() => onViewInvoice(shoot)}>
          <FileText className="mr-2 h-4 w-4" aria-hidden="true" /> Invoice
        </DropdownMenuItem>
      )}
      {canPayNow && (
        <DropdownMenuItem onSelect={() => onPayNow?.(shoot)}>
          <CreditCard className="mr-2 h-4 w-4" aria-hidden="true" /> Pay ${paymentSummary.balance.toFixed(2)}
        </DropdownMenuItem>
      )}
      {canDelete && (
        <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => onDelete?.(shoot)}>
          <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" /> Delete Shoot
        </DropdownMenuItem>
      )}
    </>
  ) : undefined

  return (
    <ShootHistoryPhotoCard
      imageUrl={heroImage}
      cover={<DeliverySpotlight services={services.map(label => ({ label, type: 'service' }))} layout="cover" />}
      address={address}
      dateLabel={displayDate}
      timeLabel={displayTime}
      photographerName={photographerName}
      statusLabel={holdStatusLabel}
      statusTone="hold"
      photoCount={photoCount}
      payment={paymentBadge}
      notes={canShowEditingNotes ? editingNotes : undefined}
      actions={photoActions}
      shootId={shoot.id}
      onOpenShoot={(photoOrigin) => onSelect(shoot, photoOrigin)}
      onImageError={onImageError}
    >
      <ShootHistoryPhotoDetails
        shootId={shoot.id}
        address={address}
        location={getShootHistoryPhotoLocation(shoot.location)}
        dateLabel={displayDate}
        timeLabel={displayTime}
        services={services}
        photographerName={photographerName}
        client={visibleClient.canShowName ? (
          <HoverCopyValue as="span" value={visibleClient.name} label="client name" />
        ) : undefined}
        indicators={<ShootActionRequestBadges shoot={shoot} />}
      />
    </ShootHistoryPhotoCard>
  )
}
