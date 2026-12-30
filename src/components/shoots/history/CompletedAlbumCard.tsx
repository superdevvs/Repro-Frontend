import { getShootDisplayStatus, getShootOperationalDate, getShootOperationalTime, hasActiveShootWork } from '@/utils/activeShootWork';
import { canSendShootToEditing } from '@/utils/shootEditingEligibility';
import { getShootPhotographerDisplayName } from '@/utils/shootPhotographerAssignments';
import { getShootDetailsServiceNames } from '@/components/shoots/details/shootDetailsPresentation';
import React, { memo, useState } from 'react'
import axios from 'axios'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { API_BASE_URL } from '@/config/env'
import { useShootCardPhoto } from '@/hooks/useShootCardPhoto'
import { selectShootCardHeroUrls } from '@/utils/shootCardHero'
import { DeliverySpotlight } from '@/components/dashboard/v2/DeliverySpotlight'
import { toast, useToast } from '@/hooks/use-toast'
import { useUserPreferences } from '@/contexts/UserPreferencesContext'
import { formatTimeForDisplay } from '@/utils/availabilityUtils'
import { getStateFullName } from '@/utils/stateUtils'
import { formatWorkflowStatus } from '@/utils/status'
import { getCheckoutLaunchToastCopy, openCheckoutLink } from '@/utils/checkoutLaunch'
import { normalizeShootPaymentSummary } from '@/utils/shootPaymentSummary'
import { ShootPaymentBadge } from '@/components/shoots/ShootPaymentBadge'
import { HoverCopyValue } from '@/components/shoots/HoverCopyValue'
import { getVisibleClientContact } from '@/utils/clientContactVisibility'
import { isSalesRepRole } from '@/utils/shootManagementAccess'
import { ShootHistoryPhotoCard } from './ShootHistoryPhotoCard'
import { captureShootOverviewOrigin, type ShootOverviewOrigin } from '../modal/shootOverviewOrigin'
import { getShootHistoryPhotoLocation, ShootHistoryPhotoDetails } from './ShootHistoryPhotoDetails'
import {
  getEditingNotes,
  formatCurrency,
  isAwaitingFinalizeShoot,
  featuredBadgeLabel,
  isFeaturedPendingShoot,
  isFeaturedShoot,
  resolveShootThumbnail,
} from './shootHistoryUtils'
import { AlertCircle, Calendar as CalendarIcon, Camera, Check, CheckCircle2, Clock, Copy, CreditCard, DollarSign, Download, Edit, FileText, Image, Layers, PauseCircle, Send, Star, Trash2, User, X, XCircle } from 'lucide-react';
import { InlineSpinner as Loader2 } from '@/components/ui/inline-spinner';
import { ShootData } from '@/types/shoots'
import { ShootActionRequestBadges } from '@/components/shoots/ShootActionRequests'

const getServiceLabel = (service: unknown): string => {
  if (typeof service === 'string') return service
  if (service && typeof service === 'object') {
    const candidate = service as { name?: unknown; label?: unknown }
    if (typeof candidate.name === 'string' && candidate.name.trim()) return candidate.name
    if (typeof candidate.label === 'string' && candidate.label.trim()) return candidate.label
  }
  return String(service ?? '')
}

async function copyClientContact(value: string, label: 'email' | 'phone') {
  try {
    await navigator.clipboard.writeText(value)
    toast({ title: `Client ${label} copied` })
  } catch {
    toast({ title: `Could not copy client ${label}`, variant: 'destructive' })
  }
}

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
    } catch (error: unknown) {
      const message = axios.isAxiosError(error)
        ? error.response?.data?.error || 'Failed to create payment link'
        : 'Failed to create payment link'
      toast({
        title: 'Error',
        description: message,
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
  scheduled: { icon: CalendarIcon, color: 'text-blue-600', bgColor: 'bg-blue-50 border-blue-200' },
  booked: { icon: CalendarIcon, color: 'text-blue-600', bgColor: 'bg-blue-50 border-blue-200' },
  in_progress: { icon: Camera, color: 'text-amber-600', bgColor: 'bg-amber-50 border-amber-200' },
  in_field: { icon: Camera, color: 'text-amber-600', bgColor: 'bg-amber-50 border-amber-200' },
  editing: { icon: Image, color: 'text-purple-600', bgColor: 'bg-purple-50 border-purple-200' },
  ready_for_review: { icon: CheckCircle2, color: 'text-indigo-600', bgColor: 'bg-indigo-50 border-indigo-200' },
  pending_review: { icon: AlertCircle, color: 'text-yellow-600', bgColor: 'bg-yellow-50 border-yellow-200' },
  rescheduled: { icon: Clock, color: 'text-orange-600', bgColor: 'bg-orange-50 border-orange-200' },
  completed: { icon: CheckCircle2, color: 'text-emerald-600', bgColor: 'bg-emerald-50 border-emerald-200' },
  on_hold: { icon: PauseCircle, color: 'text-orange-600', bgColor: 'bg-orange-50 border-orange-200' },
  hold_on: { icon: PauseCircle, color: 'text-orange-600', bgColor: 'bg-orange-50 border-orange-200' },
  cancelled: { icon: XCircle, color: 'text-red-600', bgColor: 'bg-red-50 border-red-200' },
  canceled: { icon: XCircle, color: 'text-red-600', bgColor: 'bg-red-50 border-red-200' },
  awaiting_date: { icon: AlertCircle, color: 'text-orange-600', bgColor: 'bg-orange-50 border-orange-200' },
  payment_pending: { icon: DollarSign, color: 'text-red-600', bgColor: 'bg-red-50 border-red-200' },
}

export const CompletedAlbumCard = ({
  shoot,
  onSelect,
  onDownload,
  isDownloading = false,
  isSuperAdmin = false,
  isAdmin = false,
  isClient = false,
  showPaymentStatus = false,
  isEditingManager = false,
  isEditor = false,
  onDelete,
  onViewInvoice,
  onPayNow,
  onSendToEditing,
  onApproveFeatured,
  shouldHideClientDetails = false,
  viewerRole,
  compact = false,
  photoGrid = false,
}: {
  shoot: ShootData
  onSelect: (shoot: ShootData, photoOrigin?: ShootOverviewOrigin) => void
  onDownload?: (shoot: ShootData, type: 'full' | 'web') => void | Promise<void>
  isDownloading?: boolean
  isSuperAdmin?: boolean
  isAdmin?: boolean
  isClient?: boolean
  showPaymentStatus?: boolean
  isEditingManager?: boolean
  isEditor?: boolean
  onDelete?: (shoot: ShootData) => void
  onViewInvoice?: (shoot: ShootData) => void
  onPayNow?: (shoot: ShootData) => void
  onSendToEditing?: (shoot: ShootData) => void
  onApproveFeatured?: (shoot: ShootData) => void
  shouldHideClientDetails?: boolean
  viewerRole?: string
  compact?: boolean
  photoGrid?: boolean
}) => {
  const { formatDate: formatDatePref } = useUserPreferences()
  // Route shoot-time display through the shared Time_Formatter so canonical
  // values (HH:mm and HH:mm:ss, e.g. 07:00:00) render as 12-hour text (7:00 AM).
  const formatTime = formatTimeForDisplay
  const formatDisplayDateLocal = (value?: string | null, isScheduledDate = false) => {
    if (!value) return '—'
    try { return formatDatePref(isScheduledDate ? value : new Date(value)) } catch { return value ?? '—' }
  }
  const { image: heroImage, onImageError } = useShootCardPhoto([
    resolveShootThumbnail(shoot, 'thumb'), ...selectShootCardHeroUrls(shoot),
  ])
  const services = getShootDetailsServiceNames(shoot)
  const serviceCover = <DeliverySpotlight services={services.map(label => ({ label, type: 'service' }))} layout="cover" />
  const isInProgress = (shoot.status === 'in_progress' || shoot.workflowStatus === 'in_progress' || 
                        shoot.status === 'uploaded' || shoot.workflowStatus === 'uploaded' ||
                        shoot.status === 'editing' || shoot.workflowStatus === 'editing')
  const photoCount = isInProgress 
    ? (shoot.rawPhotoCount ?? shoot.files?.length ?? 0)
    : (shoot.media?.images?.length ?? shoot.editedPhotoCount ?? shoot.rawPhotoCount ?? shoot.files?.length ?? 0)
  const visibleClient = getVisibleClientContact({
    client: shoot.client,
    role: viewerRole,
    shoot,
    shouldHideClientDetails,
  })
  const showPlaceholder = !heroImage
  const hasTour = shoot.tourPurchased || Boolean(shoot.tourLinks?.branded || shoot.tourLinks?.mls)
  const paymentSummary = normalizeShootPaymentSummary(shoot)
  const canShowPaymentStatus = showPaymentStatus && Boolean(onViewInvoice) && (
    paymentSummary.paymentStatus !== null ||
    paymentSummary.totalQuote > 0 ||
    paymentSummary.totalPaid > 0
  )
  const isPaid = paymentSummary.paymentStatus === 'paid'
  const balanceDue = paymentSummary.balance
  const hasPendingPayment = isClient && balanceDue > 0.01 && paymentSummary.paymentStatus !== 'paid'
  const operationalTime = getShootOperationalTime(shoot);
  const active = hasActiveShootWork(shoot);
  const statusValue = getShootDisplayStatus(shoot)
  const statusLabel = formatWorkflowStatus(statusValue)
  const editingNotes = getEditingNotes(shoot.notes)
  const canShowEditingNotes = Boolean(editingNotes) && (isSuperAdmin || isAdmin || isEditingManager || isEditor || isSalesRepRole(viewerRole))
  const canSendToEditing = Boolean(onSendToEditing) && canSendShootToEditing(shoot, viewerRole)
  const isApprovedFeatured = isFeaturedShoot(shoot)
  const featuredLabel = featuredBadgeLabel(shoot, isSuperAdmin || isAdmin || isEditingManager || isSalesRepRole(viewerRole))
  const canApproveFeatured = Boolean(onApproveFeatured) && (isSuperAdmin || isAdmin) && isFeaturedPendingShoot(shoot)
  const dateLabel = formatDisplayDateLocal(active ? getShootOperationalDate(shoot) : shoot.completedDate || shoot.scheduledDate, active || !shoot.completedDate)
  const timeLabel = operationalTime && operationalTime !== 'TBD' ? formatTime(operationalTime) : null
  const photographerName = !isEditor ? getShootPhotographerDisplayName(shoot) : null

  if (photoGrid) {
    const awaitingFinalize = isAwaitingFinalizeShoot(shoot)
    const gridPhotoCount = (isInProgress ? shoot.rawPhotoCount : shoot.editedPhotoCount) || photoCount
    const canDownload = Boolean(onDownload) && viewerRole !== 'photographer'
    const canDelete = (isAdmin || isSuperAdmin) && Boolean(onDelete)
    const canPay = hasPendingPayment && Boolean(onPayNow)
    const showInvoiceAction = !canSendToEditing && Boolean(onViewInvoice)
    const adminQuote = (isAdmin || isSuperAdmin) && shoot.payment?.totalQuote
    const email = visibleClient.canShowName ? visibleClient.email : null
    const phone = visibleClient.canShowName ? visibleClient.phone : null
    const hasNonDeleteActions = canSendToEditing || showInvoiceAction || canDownload || canPay
      || canApproveFeatured || Boolean(email || phone || adminQuote)

    return (
      <ShootHistoryPhotoCard
        shootId={shoot.id}
        imageUrl={heroImage}
        cover={serviceCover}
        onImageError={onImageError}
        address={shoot.location.address}
        dateLabel={dateLabel}
        timeLabel={timeLabel}
        photographerName={photographerName}
        statusLabel={awaitingFinalize ? 'Awaiting Finalize' : statusLabel}
        statusTone={statusLabel === 'Delivered' ? 'delivered' : awaitingFinalize ? 'ready' : 'progress'}
        photoCount={heroImage || gridPhotoCount > 0 ? gridPhotoCount : undefined}
        payment={canShowPaymentStatus ? <ShootPaymentBadge shoot={shoot} size="sm" className="h-6 shrink-0 rounded-full leading-none" /> : null}
        notes={canShowEditingNotes ? editingNotes : undefined}
        onOpenShoot={(photoOrigin) => onSelect(shoot, photoOrigin)}
        actions={hasNonDeleteActions || canDelete ? (
          <>
            {canSendToEditing && (
              <DropdownMenuItem onSelect={() => onSendToEditing?.(shoot)}>
                <Send aria-hidden="true" className="mr-2 h-4 w-4" />Send to Editing
              </DropdownMenuItem>
            )}
            {showInvoiceAction && (
              <DropdownMenuItem onSelect={() => onViewInvoice?.(shoot)}>
                <FileText aria-hidden="true" className="mr-2 h-4 w-4" />Invoice
              </DropdownMenuItem>
            )}
            {canDownload && (
              <DropdownMenuItem disabled={isDownloading} onSelect={() => { void onDownload?.(shoot, 'full') }}>
                {isDownloading ? <Loader2 aria-hidden="true" className="mr-2 h-4 w-4" /> : <Download aria-hidden="true" className="mr-2 h-4 w-4" />}
                {isDownloading ? 'Preparing download…' : 'Downloads'}
              </DropdownMenuItem>
            )}
            {canPay && (
              <DropdownMenuItem onSelect={() => onPayNow?.(shoot)}>
                <CreditCard aria-hidden="true" className="mr-2 h-4 w-4" />Pay now ${balanceDue.toFixed(2)}
              </DropdownMenuItem>
            )}
            {canApproveFeatured && (
              <DropdownMenuItem onSelect={() => onApproveFeatured?.(shoot)}>
                <Check aria-hidden="true" className="mr-2 h-4 w-4" />Approve Featured
              </DropdownMenuItem>
            )}
            {email && (
              <DropdownMenuItem onSelect={() => { void copyClientContact(email, 'email') }}>
                <Copy aria-hidden="true" className="mr-2 h-4 w-4" />Copy client email
              </DropdownMenuItem>
            )}
            {phone && (
              <DropdownMenuItem onSelect={() => { void copyClientContact(phone, 'phone') }}>
                <Copy aria-hidden="true" className="mr-2 h-4 w-4" />Copy client phone
              </DropdownMenuItem>
            )}
            {adminQuote ? <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Quoted total {formatCurrency(adminQuote)}</DropdownMenuLabel> : null}
            {canDelete && (
              <>
                {hasNonDeleteActions && <DropdownMenuSeparator />}
                <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => onDelete?.(shoot)}>
                  <Trash2 aria-hidden="true" className="mr-2 h-4 w-4" />Delete shoot
                </DropdownMenuItem>
              </>
            )}
          </>
        ) : undefined}
      >
        <ShootHistoryPhotoDetails
          shootId={shoot.id}
          address={shoot.location.address}
          location={getShootHistoryPhotoLocation(shoot.location)}
          dateLabel={dateLabel}
          timeLabel={timeLabel}
          services={services}
          photographerName={photographerName}
          client={visibleClient.canShowName && visibleClient.name ? <HoverCopyValue value={visibleClient.name} label="client name" textClassName="truncate" /> : null}
          indicators={(
            <div className="flex flex-wrap items-center gap-1.5 empty:hidden">
              <ShootActionRequestBadges shoot={shoot} />
              {isApprovedFeatured && <Badge variant="outline"><Star className="mr-1 h-3 w-3" />{featuredLabel}</Badge>}
              {canApproveFeatured && <Badge variant="outline">Pending featured</Badge>}
              {hasTour && <Badge variant="outline">Tour</Badge>}
            </div>
          )}
        />
      </ShootHistoryPhotoCard>
    )
  }

  return (
    <Card
      data-shoot-id={shoot.id}
      role="group"
      aria-label={`Open shoot for ${shoot.location.address}`}
      tabIndex={0}
      className={cn('overflow-hidden cursor-pointer border border-border/70 hover:border-primary/50 hover:shadow-xl transition-all group bg-card/50 backdrop-blur-sm focus-visible:ring-2 focus-visible:ring-ring', compact && 'shoot-glass-card')}
      style={compact && heroImage ? { '--shoot-glass-image': `url(${JSON.stringify(heroImage)})` } as React.CSSProperties : undefined}
      onClick={(event) => onSelect(shoot, captureShootOverviewOrigin(event.currentTarget))}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return
        event.preventDefault()
        event.currentTarget.click()
      }}
    >
      {/* Cover Image or Placeholder */}
      <div
        data-shoot-overview-preview={heroImage ? '' : undefined}
        className={cn('relative overflow-hidden', compact ? 'shoot-glass-hero' : 'h-64 bg-muted', showPlaceholder && 'min-h-56')}
      >
        {heroImage ? <img
          src={heroImage}
          alt={shoot.location.address}
          className={compact ? 'shoot-glass-card-image' : 'h-full w-full object-cover group-hover:scale-105 transition-transform duration-300'}
          loading="lazy"
          onError={onImageError}
        /> : serviceCover}
        {!showPlaceholder && !compact ? (
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
        ) : null}
        
        {/* Overlay badges */}
        <div className="absolute top-3 left-3 flex max-w-[calc(100%-1.5rem)] flex-wrap gap-2">
          {(() => {
            // Get status color based on status value
            const statusKey = statusValue.toLowerCase();
            const getStatusColor = () => {
              if (statusKey === 'active') return 'bg-cyan-600 text-white';
              if (statusKey.includes('requested')) return 'bg-blue-500 text-white';
              if (statusKey.includes('scheduled') || statusKey.includes('booked')) return 'bg-blue-500 text-white';
              if (statusKey.includes('uploaded') || statusKey.includes('completed') || statusKey.includes('photos_uploaded') || statusKey.includes('raw_uploaded')) return 'bg-indigo-500 text-white';
              if (statusKey.includes('editing')) return 'bg-purple-500 text-white';
              // Review status removed - no longer needed
              if (statusKey === 'ready' || statusKey === 'ready_for_client') return 'bg-amber-500 text-white';
              if (statusKey.includes('delivered') || statusKey.includes('admin_verified') || statusKey.includes('workflow_completed') || statusKey.includes('client_delivered') || statusKey.includes('finalized') || statusKey.includes('finalised')) return 'bg-emerald-500 text-white';
              if (statusKey.includes('declined')) return 'bg-red-500 text-white';
              if (statusKey.includes('cancel')) return 'border border-red-500/80 bg-red-500/10 text-red-700 shadow-[0_0_0_1px_rgba(239,68,68,0.35)] dark:bg-red-950/40 dark:text-red-200';
              if (statusKey.includes('hold')) return 'bg-amber-500 text-white';
              return 'bg-emerald-500 text-white'; // Default
            };
            return (
              <Badge className={getStatusColor()}>
                <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                {statusLabel}
              </Badge>
            );
          })()}
        </div>

        {/* Paid/Unpaid badge - Lower right (non-hover) */}
        {canShowPaymentStatus && (
          <div className="absolute bottom-3 right-3 opacity-100 group-hover:opacity-0 transition-opacity">
            <ShootPaymentBadge shoot={shoot} size="sm" className="h-6 shrink-0 rounded-full leading-none" />
          </div>
        )}
        
        {/* Send to Editing button - Top right */}
        {canSendToEditing && (
          <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity">
            <Button
              size="sm"
              variant="secondary"
              className="h-8 gap-1.5 bg-purple-500/90 hover:bg-purple-600 text-white shadow-md"
              onClick={(e) => {
                e.stopPropagation()
                onSendToEditing?.(shoot)
              }}
              title="Send to Editing"
            >
              <Send className="h-4 w-4" />
              Send to Editing
            </Button>
          </div>
        )}
        
        {/* Invoice button - Top right */}
        {!canSendToEditing && onViewInvoice && (
          <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity">
            <Button
              size="sm"
              variant="secondary"
              className="h-8 gap-1.5 bg-white/90 dark:bg-gray-800/90 hover:bg-white dark:hover:bg-gray-800 text-gray-900 dark:text-gray-100 shadow-md"
              onClick={(e) => {
                e.stopPropagation()
                onViewInvoice(shoot)
              }}
              title="View Invoice"
            >
              <FileText className="h-4 w-4" />
              Invoice
            </Button>
          </div>
        )}
        
        {/* Featured state and photo count */}
        <div className="absolute bottom-3 left-3 flex max-w-[calc(100%-1.5rem)] flex-col items-start gap-2">
          {isApprovedFeatured ? (
            <Badge className="bg-amber-500 text-white shadow-sm">
              <Star className="mr-1 h-3.5 w-3.5" />
              {featuredLabel}
            </Badge>
          ) : canApproveFeatured ? (
            <Badge variant="outline" className="border-amber-300 bg-black/55 text-amber-100 shadow-sm">
              Pending featured
            </Badge>
          ) : null}
          <div className="flex items-center gap-2">
            {!showPlaceholder && <div className="flex items-center gap-1.5 bg-black/70 text-white px-2.5 py-1 rounded-full text-sm">
              <Image className="h-3.5 w-3.5" />
              <span>{photoCount} photos</span>
            </div>}
            {hasTour && (
              <div className="bg-black/70 text-white px-2.5 py-1 rounded-full text-sm">
                Tour: Yes
              </div>
            )}
          </div>
        </div>

        {/* Download and Delete buttons. Photographers keep list-view downloads; the grid icon is hidden for that role only. */}
        <div className={`absolute bottom-3 right-3 flex items-center gap-2 ${isDownloading ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'} transition-opacity`}>
          {onDownload && viewerRole !== 'photographer' && (
            <Button
              size="sm"
              variant="secondary"
              className="h-8 w-8 p-0"
              onClick={(e) => {
                e.stopPropagation()
                onDownload(shoot, 'full')
              }}
              title={isDownloading ? 'Preparing download…' : 'Downloads'} aria-label="Downloads" disabled={isDownloading} aria-busy={isDownloading}
            >
              {isDownloading ? <Loader2 aria-hidden="true" className="h-4 w-4" /> : <Download className="h-4 w-4" />}
            </Button>
          )}
          {/* Delete button - Only for admin/superadmin */}
          {(isAdmin || isSuperAdmin) && onDelete && (
            <Button
              size="sm"
              variant="destructive"
              className="h-8 w-8 p-0 bg-red-500 hover:bg-red-600"
              onClick={(e) => {
                e.stopPropagation()
                onDelete(shoot)
              }}
              title="Delete"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      <div className={compact ? 'shoot-glass-panel' : undefined}>
      {compact && <div className="shoot-glass-blur" aria-hidden="true" />}
      {/* Card Content */}
      <div className={compact ? 'p-3 space-y-1.5' : 'p-5 xl:p-6 space-y-5'}>
        <ShootActionRequestBadges shoot={shoot} />
        <div className="flex flex-col gap-3 min-[1180px]:flex-row min-[1180px]:items-start min-[1180px]:justify-between min-[1180px]:gap-4">
          <div className="flex-1 min-w-0">
            <HoverCopyValue
              as="h3"
              value={shoot.location.address}
              label="address"
              className="mb-1"
              textClassName="text-[0.95rem] font-bold leading-[1.1] break-words text-balance min-[1180px]:text-[1rem]"
            />
            <p
              className="text-[0.72rem] leading-[1.2] text-muted-foreground break-words min-[1180px]:text-[0.78rem]"
              title={`${shoot.location.city}, ${getStateFullName(shoot.location.state)} ${shoot.location.zip}`}
            >
              {shoot.location.city}, {getStateFullName(shoot.location.state)} {shoot.location.zip}
            </p>
          </div>
          <div className="flex flex-col items-start gap-1 text-xs text-muted-foreground flex-shrink-0 min-[1180px]:items-end min-[1180px]:text-sm">
            <div className="flex items-center gap-2">
              <CalendarIcon className="h-3.5 w-3.5 min-[1180px]:h-4 min-[1180px]:w-4" />
              <span className="font-medium">{dateLabel}</span>
            </div>
            {timeLabel && (
              <div className="flex items-center gap-2">
                <Clock className="h-3.5 w-3.5 min-[1180px]:h-4 min-[1180px]:w-4" />
                <span className="font-medium">{timeLabel}</span>
              </div>
            )}
            {shoot.payment?.totalQuote && (isSuperAdmin || isAdmin) && (
              <span className="text-sm font-semibold text-foreground">{formatCurrency(shoot.payment.totalQuote)}</span>
            )}
          </div>
        </div>

        <div className={cn('border-b border-border/50', compact ? 'space-y-1 pb-1.5' : 'space-y-2 pb-3')}>
          <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
            <Layers className="h-3.5 w-3.5" />
            <span>Services</span>
          </div>
          {shoot.services && shoot.services.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {services.map((service, idx) => (
                <Badge
                  key={idx}
                  variant="secondary"
                  className="bg-primary/10 text-primary hover:bg-primary/20 font-medium px-2 py-0.5 text-xs rounded-md border border-primary/20"
                >
                  {getServiceLabel(service)}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground/70 italic">No services assigned</p>
          )}
        </div>

        <div
          className={cn(
            'grid gap-4',
            !compact && 'pt-2 border-t border-border/50',
            visibleClient.canShowName ? 'grid-cols-2' : 'grid-cols-1'
          )}
        >
          {visibleClient.canShowName && (
            <div className={cn('min-w-0', compact ? 'space-y-0.5' : 'space-y-1')}>
              <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                <User className="h-3.5 w-3.5" />
                <span>Client</span>
              </div>
              <HoverCopyValue value={visibleClient.name} label="client name" textClassName="text-sm font-semibold truncate" />
              <HoverCopyValue value={visibleClient.email} label="client email" textClassName="text-xs text-muted-foreground truncate" />
              <HoverCopyValue value={visibleClient.phone} label="client phone" textClassName="text-xs text-muted-foreground truncate" />
            </div>
          )}
          {!isEditor && (
            <div className={cn('min-w-0', compact ? 'space-y-0.5 text-right' : 'space-y-1')}>
              <div className={cn('flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide', compact && 'justify-end')}>
                <Camera className="h-3.5 w-3.5" />
                <span>Photographer</span>
              </div>
              <p className="text-sm font-semibold truncate">{photographerName}</p>
            </div>
          )}
        </div>

        {hasPendingPayment && onPayNow && (
          <div className="pt-3 border-t border-border/50">
            <Button
              size="sm"
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={(e) => {
                e.stopPropagation()
                onPayNow(shoot)
              }}
            >
              <CreditCard className="mr-2 h-4 w-4" />
              Pay now ${balanceDue.toFixed(2)}
            </Button>
          </div>
        )}

        {canApproveFeatured && (
          <div className="pt-3 border-t border-border/50">
            <Button
              size="sm"
              className="w-full bg-amber-500 text-white hover:bg-amber-600"
              onClick={(e) => {
                e.stopPropagation()
                onApproveFeatured?.(shoot)
              }}
            >
              <Check className="mr-2 h-4 w-4" />
              Approve Featured
            </Button>
          </div>
        )}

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
}
