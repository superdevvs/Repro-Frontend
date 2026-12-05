import { getShootOperationalDate, getShootOperationalTime, getShootDisplayStatus } from '@/utils/activeShootWork';
import { getShootPhotographerDisplayName } from '@/utils/shootPhotographerAssignments';
import { canSendShootToEditing } from '@/utils/shootEditingEligibility';
import { getShootDetailsServiceNames } from '@/components/shoots/details/shootDetailsPresentation';
import { canManageRequestedShoots } from '@/utils/requestedShootPermissions';
import { isSalesRepRole } from '@/utils/shootManagementAccess';
import React from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Calendar, Clock, MapPin, Cloud, MoreHorizontal, ChevronRight, Layers, User, Camera, Sun, Check, X, Edit, Trash2, FileText, Send } from 'lucide-react';
import { InlineSpinner as Loader2 } from '@/components/ui/inline-spinner';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import type { ShootAction, ShootData } from '@/types/shoots';
import type { Role } from '@/components/auth/AuthProvider';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { getStateFullName } from '@/utils/stateUtils';
import { formatWorkflowStatus } from '@/utils/status';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import { normalizeImageUrl } from '@/utils/imageUrl';
import { HoverCopyValue } from '@/components/shoots/HoverCopyValue';
import { getVisibleClientContact } from '@/utils/clientContactVisibility';
import { getApprovalNotes, getEditingNotes } from '@/components/shoots/history/shootHistoryUtils';
import { ShootPaymentBadge } from '@/components/shoots/ShootPaymentBadge';
import { normalizeShootPaymentSummary } from '@/utils/shootPaymentSummary';
import { ShootActionRequestBadges } from '@/components/shoots/ShootActionRequests';
import { captureShootOverviewOrigin, type ShootOverviewOrigin } from '@/components/shoots/modal/shootOverviewOrigin';

interface SharedShootCardProps {
  shoot: ShootData;
  role: Role;
  onSelect?: (shoot: ShootData, origin?: ShootOverviewOrigin) => void;
  onPrimaryAction?: (action: ShootAction, shoot: ShootData) => void;
  onOpenWorkflow?: (shoot: ShootData) => void;
  onApprove?: (shoot: ShootData) => void;
  onDecline?: (shoot: ShootData) => void;
  onModify?: (shoot: ShootData) => void;
  onDelete?: (shoot: ShootData) => void;
  onViewInvoice?: (shoot: ShootData) => void;
  onSendToEditing?: (shoot: ShootData) => void | Promise<void>;
  shouldHideClientDetails?: boolean;
  hideHeroImage?: boolean;
  compact?: boolean;
  animateOverview?: boolean;
}

const statusColors: Record<string, string> = {
  // Main status colors
  active: 'bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-950/40 dark:text-cyan-300 dark:border-cyan-800',
  requested: 'bg-sky-100 text-sky-700 border-sky-300',
  scheduled: 'bg-blue-100 text-blue-700 border-blue-200',
  booked: 'bg-blue-100 text-blue-700 border-blue-200', // Alias for scheduled
  uploaded: 'bg-indigo-100 text-indigo-700 border-indigo-200',
  editing: 'bg-purple-100 text-purple-700 border-purple-200',
  delivered: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  
  // Legacy/alias statuses
  completed: 'bg-indigo-100 text-indigo-700 border-indigo-200', // Maps to uploaded
  raw_uploaded: 'bg-indigo-100 text-indigo-700 border-indigo-200',
  photos_uploaded: 'bg-indigo-100 text-indigo-700 border-indigo-200',
  review: 'bg-orange-100 text-orange-700 border-orange-200',
  pending_review: 'bg-orange-100 text-orange-700 border-orange-200',
  ready_for_client: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  admin_verified: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  
  // Other statuses
  on_hold: 'bg-amber-100 text-amber-700 border-amber-200',
  declined: 'bg-red-100 text-red-700 border-red-200',
  canceled: 'border-red-500/80 bg-red-500/10 text-red-700 shadow-[0_0_0_1px_rgba(239,68,68,0.35)] dark:bg-red-950/40 dark:text-red-200',
  cancelled: 'border-red-500/80 bg-red-500/10 text-red-700 shadow-[0_0_0_1px_rgba(239,68,68,0.35)] dark:bg-red-950/40 dark:text-red-200',
};

const roleDefaultActions: Record<Role, ShootAction> = {
  client: { label: 'View Media', action: 'view_media' },
  photographer: { label: 'Upload RAW', action: 'upload_raw' },
  editor: { label: 'Start Editing', action: 'upload_final' },
  editing_manager: { label: 'Open Workflow', action: 'open_workflow' },
  admin: { label: 'Open Workflow', action: 'open_workflow' },
  superadmin: { label: 'Open Workflow', action: 'open_workflow' },
  salesRep: { label: 'View Details', action: 'open_workflow' },
};

export const SharedShootCard: React.FC<SharedShootCardProps> = ({
  shoot,
  role,
  onSelect,
  onPrimaryAction,
  onOpenWorkflow,
  onApprove,
  onDecline,
  onModify,
  onDelete,
  onViewInvoice,
  onSendToEditing,
  shouldHideClientDetails = false,
  hideHeroImage = false,
  compact = false,
  animateOverview = false,
}) => {
  const { formatTemperature, formatTime, formatDate } = useUserPreferences();
  const normalizedStatus = getShootDisplayStatus(shoot).toLowerCase();
  const isPreShootStatus = normalizedStatus === 'scheduled' || normalizedStatus === 'booked' || normalizedStatus === 'requested' || normalizedStatus === 'on_hold';
  const showScheduleStatusPill = normalizedStatus === 'requested' || normalizedStatus === 'scheduled' || normalizedStatus === 'booked' || normalizedStatus === 'active';
  const heroImage = hideHeroImage ? null : normalizeImageUrl(shoot.heroImage) || (!isPreShootStatus ? '/placeholder.svg' : null);
  // Get status color - check both workflowStatus and status, and handle case-insensitive lookup
  const statusKey = normalizedStatus;
  const statusClass =
    statusColors[statusKey] || 
    statusColors[shoot.workflowStatus || ''] || 
    statusColors[shoot.status || ''] || 
    'bg-slate-100 text-slate-700 border-slate-200';
  const primaryAction = shoot.primaryAction || roleDefaultActions[role];
  const isSuperAdmin = role === 'superadmin';
  const isAdmin = role === 'admin';
  const isEditingManager = role === 'editing_manager';
  const isEditor = role === 'editor';
  const isClient = role === 'client';
  const canDelete = (isSuperAdmin || isAdmin) && onDelete;
  const visibleClient = getVisibleClientContact({
    client: shoot.client,
    role,
    shoot,
    shouldHideClientDetails,
  });
  const approvalNotes = getApprovalNotes(shoot.notes);
  const editingNotes = getEditingNotes(shoot.notes);
  const [isSendingToEditing, setIsSendingToEditing] = React.useState(false);
  const canShowApprovalNotes = Boolean(approvalNotes) && (isSuperAdmin || isAdmin || isEditingManager || isEditor || isSalesRepRole(role) || (normalizedStatus === 'requested' && canManageRequestedShoots(role)));
  const canShowEditingNotes = Boolean(editingNotes) && (isSuperAdmin || isAdmin || isEditingManager || isEditor || isSalesRepRole(role));
  const canSendToEditing = Boolean(onSendToEditing) && canSendShootToEditing(shoot, role);

  const handlePrimary = () => {
    const action = shoot.primaryAction || roleDefaultActions[role];
    if (action.action === 'open_workflow' && onOpenWorkflow) {
      onOpenWorkflow(shoot);
      return;
    }
    onPrimaryAction?.(action, shoot);
  };

  const handlePayNow = (e: React.MouseEvent) => {
    e.stopPropagation();
    const payAction: ShootAction = { label: 'Pay now', action: 'pay' };
    onPrimaryAction?.(payAction, shoot);
  };

  const handleSendToEditingClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!onSendToEditing || isSendingToEditing) return;
    setIsSendingToEditing(true);
    try {
      await onSendToEditing(shoot);
    } finally {
      setIsSendingToEditing(false);
    }
  };

  const bracketMode = shoot.package?.bracketMode || null;
  const bracketSummary =
    bracketMode && shoot.package?.expectedDeliveredCount
      ? `${bracketMode}-bracket · ${shoot.package.expectedDeliveredCount * bracketMode} RAW expected`
      : null;

  const isSalesRep = isSalesRepRole(role);
  const canShowPaymentStatus = isSuperAdmin || isAdmin || isClient || isSalesRep;
  const paymentSummary = normalizeShootPaymentSummary(shoot);
  // Clients use this for Pay Now visibility; staff see <ShootPaymentBadge> instead.
  const isPaid = paymentSummary.paymentStatus === 'paid' || paymentSummary.balance <= 0.01;

  // Format the date from the shoot's intended local calendar day so it never
  // drifts across browser timezones.
  const operationalTime = getShootOperationalTime(shoot);
  const shootLocalDate = getShootOperationalDate(shoot);
  const formattedDate = shootLocalDate
    ? formatDate(shootLocalDate)
    : 'Not scheduled';
  const canAnimateOverview = animateOverview && Boolean(onSelect);

  return (
    <Card
      data-shoot-id={canAnimateOverview ? shoot.id : undefined}
      role={canAnimateOverview ? 'group' : undefined}
      aria-label={canAnimateOverview ? `Open shoot for ${shoot.location.address}` : undefined}
      tabIndex={canAnimateOverview ? 0 : undefined}
      className={cn('overflow-hidden border border-border/70 hover:border-primary/50 transition-all hover:shadow-xl cursor-pointer bg-card/50 backdrop-blur-sm group flex flex-col', compact && 'shoot-glass-card', canAnimateOverview && 'focus-visible:ring-2 focus-visible:ring-ring')}
      style={compact && heroImage ? { '--shoot-glass-image': `url(${JSON.stringify(heroImage)})` } as React.CSSProperties : undefined}
      onClick={(event) => {
        if (canAnimateOverview) onSelect?.(shoot, captureShootOverviewOrigin(event.currentTarget));
        else onSelect?.(shoot);
      }}
      onKeyDown={canAnimateOverview ? (event) => {
        if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
        event.preventDefault();
        event.currentTarget.click();
      } : undefined}
    >
      {/* Hero Image */}
      {heroImage && (
        <div
          data-shoot-overview-preview={canAnimateOverview && heroImage !== '/placeholder.svg' ? '' : undefined}
          className={cn('relative w-full overflow-hidden', compact ? 'shoot-glass-hero' : 'h-56')}
        >
          <img src={heroImage} alt={shoot.location.address} className={compact ? 'shoot-glass-card-image' : 'h-full w-full object-cover'} loading="lazy" />
        
        {/* Status Badge - Left */}
        <div className="absolute top-4 left-4 flex items-center gap-2">
          <Badge 
            className={cn('capitalize text-base font-medium px-6 py-2 rounded-full shadow-lg', statusClass)}
          >
            {formatWorkflowStatus(getShootDisplayStatus(shoot))}
          </Badge>
        </div>

        {/* Weather & Pay Button - Right */}
        <div className="absolute top-4 right-4 flex items-center gap-2">
          {shoot.weather?.temperature && (
            <div className="flex items-center gap-1.5 bg-background/90 backdrop-blur px-3 py-1.5 rounded-full shadow-md">
              <Sun className="h-4 w-4 text-orange-500" />
              <span className="font-semibold text-sm">
                {(() => {
                  const raw = shoot.weather.temperature;
                  const num = typeof raw === 'number' ? raw : parseFloat(String(raw));
                  return Number.isFinite(num) ? formatTemperature(num) : raw;
                })()}
              </span>
            </div>
          )}
          
          {/* Send to Editing Button */}
          {canSendToEditing && (
            <Button 
              onClick={handleSendToEditingClick}
              className="bg-purple-500 hover:bg-purple-600 text-white font-semibold px-3 py-1.5 rounded-full shadow-lg opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity"
              size="sm"
              variant="outline"
              title="Send to Editing"
              aria-label="Send to Editing"
              disabled={isSendingToEditing}
            >
              {isSendingToEditing ? (
                <Loader2 aria-hidden="true" className="h-4 w-4" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          )}
          
          {/* Invoice Button - Available for all roles */}
          {onViewInvoice && (
            <Button 
              onClick={(e) => {
                e.stopPropagation();
                onViewInvoice(shoot);
              }}
              className="bg-blue-500 hover:bg-blue-600 text-white font-semibold px-3 py-1.5 rounded-full shadow-lg opacity-0 group-hover:opacity-100 transition-opacity"
              size="sm"
              variant="outline"
              title="View Invoice"
            >
              <FileText className="h-4 w-4" />
            </Button>
          )}
          
          {/* Delete Button - Only for admin/superadmin */}
          {canDelete && (
            <Button 
              onClick={(e) => {
                e.stopPropagation();
                onDelete?.(shoot);
              }}
              className="bg-red-500 hover:bg-red-600 text-white font-semibold px-3 py-1.5 rounded-full shadow-lg opacity-0 group-hover:opacity-100 transition-opacity"
              size="sm"
              variant="destructive"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
          
          {/* Pay Now Button - Only show to clients for their own shoots if not paid and not cancelled/declined */}
          {isClient && !isPaid && !['cancelled', 'canceled', 'declined'].includes(normalizedStatus) && (
            <Button 
              onClick={handlePayNow}
              className="bg-red-500 hover:bg-red-600 text-white font-semibold px-6 py-2 rounded-full shadow-lg"
              size="sm"
            >
              Pay now
            </Button>
          )}
        </div>
        </div>
      )}

      <div className={compact ? 'shoot-glass-panel' : undefined}>
      {compact && heroImage && <div className="shoot-glass-blur" aria-hidden="true" />}
      {/* Card Content */}
      <div className={cn('flex flex-col', compact ? 'p-3 space-y-1.5' : 'p-5 xl:p-6 space-y-5')}>
        {/* Address & Date Header */}
        <div className="space-y-2">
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
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <ShootActionRequestBadges shoot={shoot} />
                {showScheduleStatusPill && (!heroImage || normalizedStatus !== 'active') && (
                  <Badge
                    className={cn(
                      'inline-flex w-fit rounded-md border px-2.5 py-0.5 text-xs font-semibold capitalize',
                      statusClass,
                    )}
                  >
                    {formatWorkflowStatus(getShootDisplayStatus(shoot))}
                  </Badge>
                )}
                {canShowPaymentStatus && (
                  <ShootPaymentBadge shoot={shoot} size="sm" className="h-6 shrink-0 rounded-full leading-none" />
                )}
              </div>
            </div>
            {/* Date and Time stacked vertically on the right */}
            <div className="flex flex-col items-start gap-1 text-xs text-muted-foreground flex-shrink-0 min-[1180px]:items-end min-[1180px]:text-sm">
              <div className="flex items-center gap-2">
                <Calendar className="h-3.5 w-3.5 min-[1180px]:h-4 min-[1180px]:w-4" />
                <span className="font-medium">{formattedDate}</span>
              </div>
              {operationalTime && operationalTime !== 'TBD' && (
                <div className="flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5 min-[1180px]:h-4 min-[1180px]:w-4" />
                  <span className="font-medium">{formatTime(operationalTime)}</span>
                </div>
              )}
              {shoot.payment?.totalQuote && (isSuperAdmin || isClient) && (
                <span className="text-sm font-semibold text-foreground">${shoot.payment.totalQuote.toLocaleString()}</span>
              )}
            </div>
          </div>
        </div>

        {/* Services - Prominent Display */}
        {(() => {
          const services = getShootDetailsServiceNames(shoot);
          
          // Always show services section
          return (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                <Layers className="h-3.5 w-3.5" />
                <span>Services</span>
                {services.length === 0 && (
                  <span className="text-xs text-muted-foreground/50 normal-case font-normal">(Empty)</span>
                )}
              </div>
              {services.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {services.map((service, index) => {
                    const serviceName = typeof service === 'string' 
                      ? service 
                      : (service as any)?.name || (service as any)?.label || String(service);
                    if (!serviceName) return null;
                    return (
                      <Badge 
                        key={index} 
                        variant="secondary" 
                        className="bg-primary/10 text-primary hover:bg-primary/20 font-medium px-2 py-0.5 text-xs rounded-md border border-primary/20"
                      >
                        {serviceName}
                      </Badge>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground/70 italic">No services assigned</p>
              )}
            </div>
          );
        })()}

        {/* Client & Photographer Info */}
        <div
          className={cn(
            'grid gap-4 pt-2 border-t border-border/50',
            visibleClient.canShowName ? 'grid-cols-2' : 'grid-cols-1'
          )}
        >
          {visibleClient.canShowName && (
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                <User className="h-3.5 w-3.5" />
                <span>Client</span>
              </div>
              <HoverCopyValue value={visibleClient.name} label="client name" textClassName="text-sm font-semibold" />
              <HoverCopyValue value={visibleClient.email} label="client email" textClassName="text-xs text-muted-foreground truncate" />
              <HoverCopyValue value={visibleClient.phone} label="client phone" textClassName="text-xs text-muted-foreground truncate" />
            </div>
          )}
          
          {getShootPhotographerDisplayName(shoot) !== 'Unassigned' && (
            <div className={cn('space-y-1 min-w-0', compact && 'text-right')}>
              <div className={cn('flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide', compact && 'justify-end')}>
                <Camera className="h-3.5 w-3.5" />
                <span>Photographer</span>
              </div>
              <p className="text-sm font-semibold">{getShootPhotographerDisplayName(shoot)}</p>
            </div>
          )}
        </div>

        {/* Additional Info & Metadata */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/50">
          <div className="flex flex-wrap items-center gap-2">
            {!heroImage && canSendToEditing && (
              <Button onClick={handleSendToEditingClick} size="sm" variant="outline"
                className="h-8 gap-1.5" title="Send to Editing" disabled={isSendingToEditing}>
                {isSendingToEditing ? <Loader2 aria-hidden="true" className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
                Send to Editing
              </Button>
            )}
            {bracketSummary && (
              <Badge variant="secondary" className="flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium">
                <Layers className="h-3 w-3" />
                {bracketSummary}
              </Badge>
            )}
            {shoot.missingRaw && (
              <Badge variant="destructive" className="rounded-md px-2.5 py-1 text-xs font-medium">
                Missing RAW · {shoot.rawMissingCount}
              </Badge>
            )}
            {shoot.missingFinal && (
              <Badge variant="destructive" className="rounded-md px-2.5 py-1 text-xs font-medium">
                Missing Finals · {shoot.editedMissingCount}
              </Badge>
            )}
            {/* Invoice Button */}
            {onViewInvoice && (
              <Button 
                onClick={(e) => {
                  e.stopPropagation();
                  onViewInvoice(shoot);
                }}
                size="sm"
                variant="outline"
                className="h-8 gap-1.5"
                title="View Invoice"
              >
                <FileText className="h-3.5 w-3.5" />
                Invoice
              </Button>
            )}
          </div>
        </div>

        {/* Action buttons for requested shoots - Visible to requested-shoot managers */}
        {normalizedStatus === 'requested' && canManageRequestedShoots(role) && (onApprove || onDecline || onModify) && (
          <div className="flex flex-wrap gap-2 pt-4 border-t border-blue-200">
            {onApprove && (
              <Button
                size="sm"
                className="bg-green-600 hover:bg-green-700 text-white"
                onClick={(e) => {
                  e.stopPropagation();
                  onApprove(shoot);
                }}
              >
                <Check className="h-4 w-4 mr-1" />
                Approve
              </Button>
            )}
            {onModify && (
              <Button
                size="sm"
                variant="outline"
                onClick={(e) => {
                  e.stopPropagation();
                  onModify(shoot);
                }}
              >
                <Edit className="h-4 w-4 mr-1" />
                Modify
              </Button>
            )}
            {onDecline && (
              <Button
                size="sm"
                variant="outline"
                className="text-red-600 hover:text-red-700 hover:bg-red-50"
                onClick={(e) => {
                  e.stopPropagation();
                  onDecline(shoot);
                }}
              >
                <X className="h-4 w-4 mr-1" />
                Decline
              </Button>
            )}
          </div>
        )}
      </div>
      {(canShowApprovalNotes && approvalNotes) || (canShowEditingNotes && editingNotes) ? (
        <div className="overflow-hidden rounded-b-lg border-t border-gray-200 dark:border-slate-700/40">
          {canShowApprovalNotes && approvalNotes && (
            <div className="bg-gray-100 px-3 py-1.5 text-xs sm:px-4 dark:bg-slate-900/40">
              <span className="text-gray-700 font-medium dark:text-slate-300">Approval notes :</span>{' '}
              <span className="text-gray-600 dark:text-slate-400">{approvalNotes}</span>
            </div>
          )}
          {canShowEditingNotes && editingNotes && (
            <div className="bg-gray-100 px-3 py-1.5 text-xs sm:px-4 dark:bg-purple-900/30">
              <span className="text-gray-700 font-medium dark:text-purple-400">Editing notes :</span>{' '}
              <span className="text-gray-600 dark:text-purple-300">{editingNotes}</span>
            </div>
          )}
        </div>
      ) : null}
      </div>
    </Card>
  );
};

export default SharedShootCard;
