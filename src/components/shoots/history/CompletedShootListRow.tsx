import { getShootDisplayStatus, getShootOperationalDate, getShootOperationalTime, hasActiveShootWork } from '@/utils/activeShootWork';
import { canSendShootToEditing } from '@/utils/shootEditingEligibility';
import { getShootPhotographerDisplayName } from '@/utils/shootPhotographerAssignments';
import React, { memo, useState } from 'react'
import { getShootDetailsServiceNames } from '@/components/shoots/details/shootDetailsPresentation'
import axios from 'axios'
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
import { hasActiveTextSelection } from '@/lib/textSelection'
import { API_BASE_URL } from '@/config/env'
import { useShootCardPhoto } from '@/hooks/useShootCardPhoto'
import { selectShootCardHeroUrls } from '@/utils/shootCardHero'
import { DeliverySpotlight } from '@/components/dashboard/v2/DeliverySpotlight'
import { useToast } from '@/hooks/use-toast'
import { useUserPreferences } from '@/contexts/UserPreferencesContext'
import { formatTimeForDisplay } from '@/utils/availabilityUtils'
import { getStateFullName } from '@/utils/stateUtils'
import { formatWorkflowStatus } from '@/utils/status'
import { getCheckoutLaunchToastCopy, openCheckoutLink } from '@/utils/checkoutLaunch'
import { normalizeShootPaymentSummary } from '@/utils/shootPaymentSummary'
import { ShootPaymentBadge } from '@/components/shoots/ShootPaymentBadge'
import { getVisibleClientContact } from '@/utils/clientContactVisibility'
import { isSalesRepRole } from '@/utils/shootManagementAccess'
import { captureShootOverviewOrigin, type ShootOverviewOrigin } from '../modal/shootOverviewOrigin'
import {
  getEditingNotes,
  formatCurrency,
  getShootStatusBadgeClass,
  isAwaitingFinalizeShoot,
  featuredBadgeLabel,
  isFeaturedPendingShoot,
  isFeaturedShoot,
  resolveShootThumbnail,
} from './shootHistoryUtils'
import { AlertCircle, Calendar as CalendarIcon, Camera, Check, CheckCircle2, ChevronRight, Clock, CreditCard, DollarSign, Download, Edit, FileText, Image, Layers, PauseCircle, Send, Star, Trash2, User, X, XCircle } from 'lucide-react';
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

export const CompletedShootListRow = ({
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
  const spotlightServices = getShootDetailsServiceNames(shoot).map(label => ({ label, type: 'service' }))
  const isInProgress = (shoot.status === 'in_progress' || shoot.workflowStatus === 'in_progress' || 
                        shoot.status === 'uploaded' || shoot.workflowStatus === 'uploaded' ||
                        shoot.status === 'editing' || shoot.workflowStatus === 'editing')
  const photoCount = isInProgress 
    ? (shoot.rawPhotoCount ?? shoot.files?.length ?? 0)
    : (shoot.media?.images?.length ?? shoot.editedPhotoCount ?? shoot.rawPhotoCount ?? shoot.files?.length ?? 0)
  const hasTour = shoot.tourPurchased || Boolean(shoot.tourLinks?.branded || shoot.tourLinks?.mls)
  const visibleClient = getVisibleClientContact({
    client: shoot.client,
    role: viewerRole,
    shoot,
    shouldHideClientDetails,
  })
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
  // `ready` shoots sit in the delivered/edited buckets but are not delivered
  // until finalized; flag that for staff so it is not mistaken for delivered.
  const showAwaitingFinalize = !isClient && isAwaitingFinalizeShoot(shoot)

  const serviceLabels = getShootDetailsServiceNames(shoot)
  const showDownload = Boolean(onDownload) && viewerRole !== 'photographer'

  return (
    <Card
      data-shoot-id={shoot.id}
      role="group"
      aria-label={`Open shoot for ${shoot.location.address}`}
      tabIndex={0}
      className="cursor-pointer overflow-hidden hover:border-primary/60 hover:shadow-md transition-all group focus-visible:ring-2 focus-visible:ring-ring"
      onClick={(event) => {
        if (!event.currentTarget.contains(event.target as Node) || hasActiveTextSelection(event.currentTarget)) return
        onSelect(shoot, captureShootOverviewOrigin(event.currentTarget))
      }}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return
        event.preventDefault()
        event.currentTarget.click()
      }}
    >
      <div className="sm:hidden">
        <div className="flex gap-3 px-3 pb-2.5 pt-3">
          <div data-shoot-overview-preview={heroImage ? '' : undefined} className="relative h-[115px] w-32 flex-shrink-0 overflow-hidden rounded-xl bg-muted shadow-sm">
            {heroImage ? <img
              src={heroImage}
              alt={shoot.location.address}
              className="absolute inset-0 h-full w-full object-cover"
              loading="lazy"
              onError={onImageError}
            /> : <DeliverySpotlight services={spotlightServices} layout="thumbnail" />}
            <Badge
              variant="outline"
              className={cn(
                'absolute left-2 top-2 h-5 rounded-full px-2 text-[10px] font-semibold capitalize leading-none shadow-sm',
                getShootStatusBadgeClass(statusValue)
              )}
            >
              {statusLabel || 'Status'}
            </Badge>
            {showAwaitingFinalize && (
              <Badge
                variant="outline"
                className="absolute right-2 top-2 h-5 rounded-full border-amber-300 bg-amber-50 px-2 text-[10px] font-semibold leading-none text-amber-700 shadow-sm dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
              >
                Awaiting Finalize
              </Badge>
            )}
            {isApprovedFeatured ? (
              <Badge className="absolute bottom-2 left-2 h-5 rounded-full bg-amber-500 px-2 text-[10px] font-semibold text-white shadow-sm">
                <Star className="mr-1 h-3 w-3" />
                {featuredLabel}
              </Badge>
            ) : canApproveFeatured ? (
              <Badge variant="outline" className="absolute bottom-2 left-2 h-5 rounded-full border-amber-300 bg-black/60 px-2 text-[10px] font-semibold text-amber-100 shadow-sm">
                Pending
              </Badge>
            ) : null}
          </div>
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex items-start justify-between gap-2">
              <h3 className="min-w-0 flex-1 select-text cursor-text truncate text-[15px] font-bold leading-tight" title={shoot.location.address}>
                {shoot.location.address}
              </h3>
              <div className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
                {showDownload && onDownload && (
                  <Button size="icon" variant="outline" className="h-7 w-7" onClick={() => onDownload(shoot, 'full')} title={isDownloading ? 'Preparing download…' : 'Downloads'} aria-label="Downloads" disabled={isDownloading} aria-busy={isDownloading}>
                    {isDownloading ? <Loader2 aria-hidden="true" className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
                  </Button>
                )}
              </div>
            </div>
            <p className="mb-2 select-text cursor-text truncate text-[12px] leading-tight text-muted-foreground" title={`${shoot.location.city}, ${getStateFullName(shoot.location.state)} ${shoot.location.zip}`}>
              {shoot.location.city}, {getStateFullName(shoot.location.state)} {shoot.location.zip}
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted-foreground">
              <ShootActionRequestBadges shoot={shoot} />
              <span className="flex items-center gap-1.5">
                <CalendarIcon className="h-3.5 w-3.5" />
                <span>{formatDisplayDateLocal(active ? getShootOperationalDate(shoot) : shoot.completedDate || shoot.scheduledDate, active || !shoot.completedDate)}</span>
              </span>
              {operationalTime && operationalTime !== 'TBD' && (
                <span className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  <span>{formatTime(operationalTime)}</span>
                </span>
              )}
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/50 pt-2">
              <div className="min-w-0 text-[11px] text-muted-foreground">
                <div className="flex min-w-0 items-center gap-1.5">
                  {!isEditor ? <Camera className="h-3.5 w-3.5 shrink-0" /> : <User className="h-3.5 w-3.5 shrink-0" />}
                  <span className="truncate font-semibold text-foreground">
                    {!isEditor ? (getShootPhotographerDisplayName(shoot)) : shoot.client.name}
                  </span>
                </div>
              </div>
              {canShowPaymentStatus && (
                <ShootPaymentBadge shoot={shoot} size="sm" className="h-6 shrink-0 rounded-full leading-none" />
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center justify-between border-t border-border/50 px-3 py-1.5">
          <div className="flex min-w-0 items-center text-[12px] text-muted-foreground">
            <div className="flex min-w-0 items-center gap-2 pr-3">
              <Layers className="h-3.5 w-3.5 shrink-0" />
              <span className="font-medium text-foreground">Services</span>
              {serviceLabels.length > 0 ? (
                <Badge variant="secondary" className="h-5 rounded-full px-2 text-[10px]">
                  {serviceLabels.length}
                </Badge>
              ) : (
                <span className="truncate italic">None</span>
              )}
            </div>
            <div className="flex items-center gap-1.5 border-l border-border/70 pl-3">
              <Image className="h-3.5 w-3.5 shrink-0" />
              <span className="whitespace-nowrap">{photoCount} photos</span>
            </div>
          </div>
          <div className="ml-3 flex shrink-0 items-center gap-1.5 border-l border-border/70 pl-3" onClick={(e) => e.stopPropagation()}>
            {onViewInvoice && (
              <Button size="icon" variant="outline" className="h-7 w-7" onClick={() => onViewInvoice(shoot)} title="View Invoice">
                <FileText className="h-3.5 w-3.5" />
              </Button>
            )}
            {canApproveFeatured && (
              <Button size="icon" className="h-7 w-7 bg-amber-500 text-white hover:bg-amber-600" onClick={() => onApproveFeatured?.(shoot)} title="Approve Featured">
                <Check className="h-3.5 w-3.5" />
              </Button>
            )}
            {(isSuperAdmin || isAdmin) && onDelete && (
              <Button size="icon" variant="destructive" className="h-7 w-7 bg-red-500 hover:bg-red-600" onClick={() => onDelete(shoot)} title="Delete">
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </div>
        </div>
      </div>
      <div className="hidden items-stretch gap-3 p-3 sm:flex sm:gap-4 sm:p-4">
        {/* Thumbnail - Small square on mobile, rectangular landscape on desktop */}
        <div data-shoot-overview-preview={heroImage ? '' : undefined} className="relative w-32 min-h-[80px] overflow-hidden rounded-lg flex-shrink-0 self-stretch bg-muted shadow-sm sm:w-48 min-[1180px]:w-56">
          {heroImage ? <img
            src={heroImage}
            alt={shoot.location.address} 
            className="absolute inset-0 h-full w-full object-cover"
            loading="lazy"
            onError={onImageError}
          /> : <DeliverySpotlight services={spotlightServices} layout="thumbnail" />}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0 flex flex-col">
          <div className="flex flex-col gap-3">
            {/* Top row: Address + date */}
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 sm:gap-4">
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <h3
                  className="select-text cursor-text text-[0.92rem] font-bold leading-[1.1] break-words text-balance min-[1180px]:text-[0.98rem]"
                  title={shoot.location.address}
                >
                  {shoot.location.address}
                </h3>
                <Badge
                  variant="outline"
                  className={cn(
                    'h-5 rounded-full px-2 text-[10px] font-semibold capitalize leading-none',
                    getShootStatusBadgeClass(statusValue)
                  )}
                >
                  {statusLabel || 'Status'}
                </Badge>
                <ShootActionRequestBadges shoot={shoot} />
                {showAwaitingFinalize && (
                  <Badge
                    variant="outline"
                    className="h-5 rounded-full border-amber-300 bg-amber-50 px-2 text-[10px] font-semibold leading-none text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                  >
                    Awaiting Finalize
                  </Badge>
                )}
                {isApprovedFeatured ? (
                  <Badge className="h-5 rounded-full bg-amber-500 px-2 text-[10px] font-semibold text-white">
                    <Star className="mr-1 h-3 w-3" />
                    {featuredLabel}
                  </Badge>
                ) : canApproveFeatured ? (
                  <Badge variant="outline" className="h-5 rounded-full border-amber-400/70 px-2 text-[10px] font-semibold text-amber-600 dark:text-amber-300">
                    Pending featured
                  </Badge>
                ) : null}
              </div>
              <p
                className="select-text cursor-text text-[0.72rem] leading-[1.2] text-muted-foreground break-words min-[1180px]:text-[0.78rem]"
                title={`${shoot.location.city}, ${getStateFullName(shoot.location.state)} ${shoot.location.zip}`}
              >
                {shoot.location.city}, {getStateFullName(shoot.location.state)} {shoot.location.zip}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground flex-shrink-0 min-[1180px]:justify-end min-[1180px]:gap-3 min-[1180px]:text-sm">
              <div className="flex items-center gap-2">
                <CalendarIcon className="h-3.5 w-3.5 min-[1180px]:h-4 min-[1180px]:w-4" />
                <span className="font-medium">{formatDisplayDateLocal(active ? getShootOperationalDate(shoot) : shoot.completedDate || shoot.scheduledDate, active || !shoot.completedDate)}</span>
              </div>
              {operationalTime && operationalTime !== 'TBD' && (
                <div className="flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5 min-[1180px]:h-4 min-[1180px]:w-4" />
                  <span className="font-medium">{formatTime(operationalTime)}</span>
                </div>
              )}
              {canShowPaymentStatus && (
                <ShootPaymentBadge shoot={shoot} size="sm" className="h-6 shrink-0 rounded-full leading-none" />
              )}
            </div>
            </div>

            {/* Services */}
            {(() => {
              const services = serviceLabels;
              return (
                <div className="flex flex-wrap items-start gap-2 pt-2 border-t border-border/50">
                  <div className="flex items-center gap-2 pt-0.5 text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                    <Layers className="h-3.5 w-3.5" />
                    <span>Services</span>
                  </div>
                  {services.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {services.map((service, idx) => {
                        const serviceName = getServiceLabel(service);
                        if (!serviceName) return null;
                        return (
                          <Badge
                            key={idx}
                            variant="secondary"
                            className="bg-primary/10 text-primary hover:bg-primary/20 font-medium px-2 py-0.5 text-xs rounded-md border border-primary/20"
                          >
                            {serviceName}
                          </Badge>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="pt-0.5 text-xs text-muted-foreground/70 italic">No services assigned</p>
                  )}
                </div>
              );
            })()}

            {/* Footer metadata */}
            <div className="flex flex-row items-center gap-3 pt-2 border-t border-border/50">
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                  {visibleClient.canShowName && (
                    <span className="flex min-w-0 items-center gap-1.5">
                      <User className="h-3.5 w-3.5 flex-shrink-0" />
                      <span className="truncate"><span className="font-semibold text-foreground">{visibleClient.name}</span></span>
                    </span>
                  )}
                  {!isEditor && (
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Camera className="h-3.5 w-3.5 flex-shrink-0" />
                      <span className="truncate"><span className="font-semibold text-foreground">{getShootPhotographerDisplayName(shoot)}</span></span>
                    </span>
                  )}
                  <span className="flex items-center gap-1.5">
                    <Image className="h-3.5 w-3.5" />
                    <span>{photoCount} photos</span>
                  </span>
                  {hasTour && (
                    <Badge variant="secondary" className="text-[10px] font-medium py-0 px-1.5">
                      Tour
                    </Badge>
                  )}
                </div>
                {visibleClient.email && (
                  <p className="mt-1 text-xs text-muted-foreground truncate">{visibleClient.email}</p>
                )}
                {visibleClient.phone && (
                  <p className="mt-1 text-xs text-muted-foreground truncate">{visibleClient.phone}</p>
                )}
              </div>
              <div className="flex flex-shrink-0 items-center gap-1.5 justify-end" onClick={(e) => e.stopPropagation()}>
                {isSuperAdmin && !isPaid && (
                  <PaymentButton shoot={shoot} onViewInvoice={onViewInvoice} />
                )}
                {canSendToEditing && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1 text-xs border-purple-300 text-purple-700 hover:bg-purple-50"
                    onClick={(e) => {
                      e.stopPropagation()
                      onSendToEditing?.(shoot)
                    }}
                    title="Send to Editing"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Send to Editing</span>
                  </Button>
                )}
                {onViewInvoice && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1 text-xs"
                    onClick={(e) => {
                      e.stopPropagation()
                      onViewInvoice(shoot)
                    }}
                    title="View Invoice"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Invoice</span>
                  </Button>
                )}
                {hasPendingPayment && onPayNow && (
                  <Button
                    size="sm"
                    className="h-7 gap-1 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={(e) => {
                      e.stopPropagation()
                      onPayNow(shoot)
                    }}
                    title="Pay now"
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Pay ${balanceDue.toFixed(2)}</span>
                  </Button>
                )}
                {canApproveFeatured && (
                  <Button
                    size="sm"
                    className="h-7 gap-1 bg-amber-500 text-xs text-white hover:bg-amber-600"
                    onClick={(e) => {
                      e.stopPropagation()
                      onApproveFeatured?.(shoot)
                    }}
                    title="Approve Featured"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Approve</span>
                  </Button>
                )}
                {showDownload && onDownload && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1 text-xs"
                    onClick={(e) => {
                      e.stopPropagation()
                      onDownload(shoot, 'full')
                    }}
                    title={isDownloading ? 'Preparing download…' : 'Downloads'} aria-label="Downloads" disabled={isDownloading} aria-busy={isDownloading}
                  >
                    {isDownloading ? <Loader2 aria-hidden="true" className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
                    <span className="hidden sm:inline">Downloads</span>
                  </Button>
                )}
                {(isSuperAdmin || isAdmin) && onDelete && (
                  <Button
                    size="sm"
                    variant="destructive"
                    className="h-7 w-7 sm:w-auto sm:px-2 p-0 bg-red-500 hover:bg-red-600"
                    onClick={(e) => {
                      e.stopPropagation()
                      onDelete(shoot)
                    }}
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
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
    </Card>
  )
}
