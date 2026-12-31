import { HoldNotificationFields } from './HoldNotificationFields';
import type { HoldNotificationOptions } from './useHoldNotifications';
import { getAssignedNotificationPhotographers } from './useHoldNotifications';
import React, { lazy, Suspense, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getNotificationRecipients } from '@/services/messaging';
import { format } from 'date-fns';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { MarkAsPaidDialog, MarkAsPaidPayload } from '@/components/payments/MarkAsPaidDialog';
import { StripePaymentDialog } from '@/components/payments/StripePaymentDialog';
import type { InvoiceData } from '@/types/invoice';
import { BrightMlsImportDialog } from '@/components/integrations/BrightMlsImportDialog';
import { MmmPunchoutDialog } from '@/components/integrations/MmmPunchoutDialog';
import { ShootApprovalModal } from '../ShootApprovalModal';
import { ShootDeclineModal } from '../ShootDeclineModal';
import { AlertTriangle, PauseCircle, XCircle } from 'lucide-react';
import { InlineSpinner as Loader2 } from '@/components/ui/inline-spinner';
import { ShootData } from '@/types/shoots';
import { getShootServiceItems } from '@/utils/shootServiceItems';
import { ShootDownloadCenterDialog } from './ShootDownloadCenterDialog';
import type { ServiceDetachConfirmation } from '@/utils/shootServiceMutation';

const LazyInvoiceViewDialog = lazy(() =>
  import('@/components/invoices/InvoiceViewDialog').then((module) => ({
    default: module.InvoiceViewDialog,
  })),
);

function propertyTypeConfirmation(updates: Partial<ShootData> | null) {
  const details = updates?.propertyDetails;
  if (!details || typeof details.property_type !== 'string' || !details.property_type.trim()) return null;
  if (Object.keys(updates).some(key => !['editVersion', 'propertyDetails', 'notify_client', 'notify_photographer'].includes(key))
    || Object.keys(details).some(key => !['property_type', 'year_built', 'yearBuilt'].includes(key))) return null;
  return {
    type: details.property_type,
    year: 'year_built' in details || 'yearBuilt' in details ? String(details.year_built ?? details.yearBuilt ?? 'Unknown') : null,
  };
}

interface ShootDetailsModalDialogsProps {
  shoot: ShootData | null;
  shouldHideClientDetails: boolean;
  photographers: Array<{ id: string | number; name: string; avatar?: string }>;
  amountDue: number;
  isPaymentDialogOpen: boolean;
  isMarkPaidDialogOpen: boolean;
  isSaveConfirmOpen: boolean;
  notifyClientOnSave: boolean;
  notifyPhotographerOnSave: boolean;
  canNotifyClient: boolean;
  canNotifyPhotographer: boolean;
  isSavingChanges: boolean;
  isCancellationFeeDialogOpen: boolean;
  shouldAddCancellationFee: boolean;
  pendingAction: 'hold' | 'cancel' | null;
  isOnHoldDialogOpen: boolean;
  onHoldReason: string;
  holdNotifications: HoldNotificationOptions;
  isPuttingOnHold: boolean;
  holdDialogTitle: string;
  holdDialogDescription: string;
  holdSubmitLabel: string;
  isCancelShootDialogOpen: boolean;
  isDelivered: boolean;
  cancelDialogTitle: string;
  cancelDialogDescription: string;
  cancelSubmitLabel: string;
  cancelShootReason: string;
  isWithinCancellationFeeWindow: boolean;
  isCancellingShoot: boolean;
  isAdmin: boolean;
  isClient: boolean;
  cancelWithoutNotification: boolean;
  canClientDownloadWholeShoot?: boolean;
  canClientAccessTours?: boolean;
  isDownloadDialogOpen: boolean;
  isDownloading: boolean;
  downloadStatusMessage: string;
  isApprovalModalOpen: boolean;
  isDeclineModalOpen: boolean;
  selectedInvoice: InvoiceData | null;
  isInvoiceDialogOpen: boolean;
  brightMlsRedirectUrl: string | null;
  isMmmDialogOpen: boolean;
  isStartingMmmPunchout: boolean;
  mmmDialogRedirectUrl: string | null;
  mmmDialogError: string | null;
  pendingUpdates: Partial<ShootData> | null;
  serviceDetachConfirmation: ServiceDetachConfirmation | null;
  setIsPaymentDialogOpen: (open: boolean) => void;
  setIsMarkPaidDialogOpen: (open: boolean) => void;
  setIsSaveConfirmOpen: (open: boolean) => void;
  setPendingUpdates: (updates: Partial<ShootData> | null) => void;
  setServiceDetachConfirmation: (value: ServiceDetachConfirmation | null) => void;
  setNotifyClientOnSave: (value: boolean) => void;
  setNotifyPhotographerOnSave: (value: boolean) => void;
  setIsCancellationFeeDialogOpen: (open: boolean) => void;
  setShouldAddCancellationFee: (value: boolean) => void;
  setPendingAction: (value: 'hold' | 'cancel' | null) => void;
  setIsOnHoldDialogOpen: (open: boolean) => void;
  setOnHoldReason: (reason: string) => void;
  setIsCancelShootDialogOpen: (open: boolean) => void;
  setCancelShootReason: (reason: string) => void;
  setCancelWithoutNotification: (value: boolean) => void;
  setIsDownloadDialogOpen: (open: boolean) => void;
  setIsApprovalModalOpen: (open: boolean) => void;
  setIsDeclineModalOpen: (open: boolean) => void;
  setIsInvoiceDialogOpen: (open: boolean) => void;
  setSelectedInvoice: (invoice: InvoiceData | null) => void;
  setBrightMlsRedirectUrl: (url: string | null) => void;
  setIsMmmDialogOpen: (open: boolean) => void;
  setMmmDialogError: (message: string | null) => void;
  handlePaymentSuccess: () => void;
  handleMarkPaidConfirm: (payload: MarkAsPaidPayload) => Promise<void>;
  handleConfirmSave: () => void;
  handleCancellationFeeConfirm: () => void;
  handleMarkOnHold: () => void;
  handleCancelShoot: () => void;
  handleDownloadMedia: (size: 'original' | 'small', target?: { shootServiceId?: string | number | null; label?: string; assetType?: 'photos' }) => void;
  handleDownloadFile?: (fileId: string | number, label?: string, options?: { format?: 'jpg'; page?: number }) => void;
  handleStartMmmPunchout: () => void | Promise<void>;
  onShootUpdate?: () => void;
  onClose: () => void;
  formatTime: (value: string) => string;
}

export function ShootDetailsModalDialogs({
  shoot,
  shouldHideClientDetails,
  photographers,
  amountDue,
  isPaymentDialogOpen,
  isMarkPaidDialogOpen,
  isSaveConfirmOpen,
  notifyClientOnSave,
  notifyPhotographerOnSave,
  canNotifyClient,
  canNotifyPhotographer,
  isSavingChanges,
  isCancellationFeeDialogOpen,
  shouldAddCancellationFee,
  pendingAction,
  isOnHoldDialogOpen,
  onHoldReason,
  holdNotifications,
  isPuttingOnHold,
  holdDialogTitle,
  holdDialogDescription,
  holdSubmitLabel,
  isCancelShootDialogOpen,
  isDelivered,
  cancelDialogTitle,
  cancelDialogDescription,
  cancelSubmitLabel,
  cancelShootReason,
  isWithinCancellationFeeWindow,
  isCancellingShoot,
  isAdmin,
  isClient,
  cancelWithoutNotification,
  canClientDownloadWholeShoot = true,
  canClientAccessTours = true,
  isDownloadDialogOpen,
  isDownloading,
  downloadStatusMessage,
  isApprovalModalOpen,
  isDeclineModalOpen,
  selectedInvoice,
  isInvoiceDialogOpen,
  brightMlsRedirectUrl,
  isMmmDialogOpen,
  isStartingMmmPunchout,
  mmmDialogRedirectUrl,
  mmmDialogError,
  pendingUpdates,
  serviceDetachConfirmation,
  setIsPaymentDialogOpen,
  setIsMarkPaidDialogOpen,
  setIsSaveConfirmOpen,
  setPendingUpdates,
  setServiceDetachConfirmation,
  setNotifyClientOnSave,
  setNotifyPhotographerOnSave,
  setIsCancellationFeeDialogOpen,
  setShouldAddCancellationFee,
  setPendingAction,
  setIsOnHoldDialogOpen,
  setOnHoldReason,
  setIsCancelShootDialogOpen,
  setCancelShootReason,
  setCancelWithoutNotification,
  setIsDownloadDialogOpen,
  setIsApprovalModalOpen,
  setIsDeclineModalOpen,
  setIsInvoiceDialogOpen,
  setSelectedInvoice,
  setBrightMlsRedirectUrl,
  setIsMmmDialogOpen,
  setMmmDialogError,
  handlePaymentSuccess,
  handleMarkPaidConfirm,
  handleConfirmSave,
  handleCancellationFeeConfirm,
  handleMarkOnHold,
  handleCancelShoot,
  handleDownloadMedia,
  handleDownloadFile,
  handleStartMmmPunchout,
  onShootUpdate,
  onClose,
  formatTime,
}: ShootDetailsModalDialogsProps) {
  const shootIdNum = shoot?.id != null ? Number(shoot.id) : NaN;
  const typeUpdate = serviceDetachConfirmation ? null : propertyTypeConfirmation(pendingUpdates);
  // Admin-only recipients roster. Other roles preview effective service assignees;
  // skipping avoids a background 403 that can surface as "I don't have permission."
  const recipientsQuery = useQuery({
    queryKey: ['shoot-notification-recipients', shootIdNum],
    queryFn: () => getNotificationRecipients(shootIdNum),
    enabled: isSaveConfirmOpen && !typeUpdate && Number.isFinite(shootIdNum) && shootIdNum > 0,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const notifyPhotographers = useMemo(
    () => recipientsQuery.data
      ? recipientsQuery.data.recipients.filter((row) => row.recipient_type === 'photographer')
      : getAssignedNotificationPhotographers(shoot),
    [recipientsQuery.data, shoot],
  );

  type ShootServiceOption = string | { name?: string; label?: string };
  const shootServices = Array.isArray(shoot?.services)
    ? (shoot.services as ShootServiceOption[])
        .map((service) =>
          typeof service === 'string'
            ? service
            : service.name || service.label || String(service)
        )
        .filter(Boolean)
    : [];
  const showSilentCancelOption = isAdmin && !isDelivered;
  const cancelDialogNotice =
    showSilentCancelOption && cancelWithoutNotification
      ? 'This will permanently cancel the shoot. No emails or dashboard notifications will be sent.'
      : cancelDialogDescription;
  const paymentServiceItems = getShootServiceItems(shoot).filter((item) => item.balanceDue > 0.01);
  const isClientCancellationFeeNotice = isClient && pendingAction === 'cancel';

  return (
    <>
      {shoot && (
        <StripePaymentDialog
          isOpen={isPaymentDialogOpen}
          onClose={() => setIsPaymentDialogOpen(false)}
          amount={amountDue || Number(shoot.payment?.totalQuote || 0)}
          shootId={shoot.id}
          shootAddress={shoot.location?.fullAddress || shoot.location?.address}
          shootServices={shootServices}
          serviceItems={paymentServiceItems}
          shootDate={shoot.scheduledDate}
          shootTime={shoot.time ? formatTime(shoot.time) : undefined}
          clientName={shouldHideClientDetails ? undefined : shoot.client?.name}
          clientEmail={shouldHideClientDetails ? undefined : shoot.client?.email}
          totalQuote={shoot.payment?.totalQuote}
          totalPaid={shoot.payment?.totalPaid}
          onPaymentSuccess={handlePaymentSuccess}
          onManualPaymentConfirm={!isClient ? handleMarkPaidConfirm : undefined}
          clientCanSubmitOfflineIntent={isClient}
          onOfflineIntentSubmitted={handlePaymentSuccess}
        />
      )}

      <MarkAsPaidDialog
        isOpen={isMarkPaidDialogOpen}
        onClose={() => setIsMarkPaidDialogOpen(false)}
        onConfirm={handleMarkPaidConfirm}
        serviceItems={paymentServiceItems}
        outstandingAmount={amountDue}
        showAmountControls
        title="Mark Shoot as Paid"
        description="Select the payment method and provide any required details."
        confirmLabel="Mark as Paid"
      />

      <Dialog
        open={isSaveConfirmOpen}
        onOpenChange={(open) => {
          if (!open) {
            setIsSaveConfirmOpen(false);
            setPendingUpdates(null);
            setServiceDetachConfirmation(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>
              {serviceDetachConfirmation ? 'Confirm service removal' : 'Confirm update'}
            </DialogTitle>
            <DialogDescription>
              {serviceDetachConfirmation
                ? 'Review what will be detached and repriced before saving.'
                : typeUpdate ? 'No notifications will be sent for this property update.'
                  : 'Choose who should receive update notifications for this shoot.'}
            </DialogDescription>
          </DialogHeader>
          {typeUpdate ? (
            <dl className="space-y-2 rounded-lg border bg-muted/30 p-3 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Property type</dt>
                <dd className="break-words font-medium">{typeUpdate.type}</dd>
              </div>
              {typeUpdate.year && (
                <div>
                  <dt className="text-xs text-muted-foreground">Year built</dt>
                  <dd className="font-medium">{typeUpdate.year}</dd>
                </div>
              )}
            </dl>
          ) : (
          <div className="space-y-3 py-4">
            {serviceDetachConfirmation && (
              <div className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950/40">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
                  <div>
                    <p className="font-semibold text-amber-900 dark:text-amber-100">
                      {serviceDetachConfirmation.impact.removedServices.length === 1
                        ? '1 booked service will be removed'
                        : `${serviceDetachConfirmation.impact.removedServices.length} booked services will be removed`}
                    </p>
                    <p className="mt-1 text-xs text-amber-800 dark:text-amber-200">
                      {serviceDetachConfirmation.impact.removedServices
                        .map((service) => service.name)
                        .join(', ')}
                    </p>
                  </div>
                </div>

                {serviceDetachConfirmation.impact.leavesNoServices && (
                  <div className="rounded-md border border-amber-400 bg-amber-100 px-3 py-2 font-semibold text-amber-950 dark:border-amber-700 dark:bg-amber-900/50 dark:text-amber-50">
                    This shoot will have no services. Existing media stays attached to the shoot and can still support video-link-only delivery.
                  </div>
                )}

                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                  <span className="text-muted-foreground">Current total</span>
                  <span className="text-right">${serviceDetachConfirmation.impact.currentTotal.toFixed(2)}</span>
                  <span className="text-muted-foreground">New total</span>
                  <span className="text-right font-semibold">${serviceDetachConfirmation.impact.newTotal.toFixed(2)}</span>
                  <span className="text-muted-foreground">Already paid</span>
                  <span className="text-right">${serviceDetachConfirmation.impact.totalPaid.toFixed(2)}</span>
                  <span className="text-muted-foreground">New balance due</span>
                  <span className="text-right font-semibold">${serviceDetachConfirmation.impact.newBalance.toFixed(2)}</span>
                  {serviceDetachConfirmation.impact.paymentAllocationsReleased > 0.005 && (
                    <>
                      <span className="text-muted-foreground">Allocations redistributed</span>
                      <span className="text-right">${serviceDetachConfirmation.impact.paymentAllocationsReleased.toFixed(2)}</span>
                    </>
                  )}
                  {serviceDetachConfirmation.impact.refundCreditDue > 0.005 && (
                    <>
                      <span className="font-medium text-rose-700 dark:text-rose-300">Refund/credit due</span>
                      <span className="text-right font-semibold text-rose-700 dark:text-rose-300">
                        ${serviceDetachConfirmation.impact.refundCreditDue.toFixed(2)}
                      </span>
                    </>
                  )}
                </div>

                {serviceDetachConfirmation.impact.paymentAllocationsReleased > 0.005 && (
                  <p className="text-xs text-muted-foreground">
                    Payments stay on this booking and apply to the remaining services. Any excess requires a separate refund or credit review.
                  </p>
                )}
                {serviceDetachConfirmation.impact.allRemovedServicesUnpaid && (
                  <p className="text-xs text-muted-foreground">
                    Unpaid charges will be removed from the invoice, receipt view, and balance. Commission adjustments are recorded automatically for accounts review. Recorded payments and earned photographer/editor pay are preserved.
                  </p>
                )}

                {(serviceDetachConfirmation.impact.filesDetached > 0
                  || serviceDetachConfirmation.impact.albumsDetached > 0
                  || serviceDetachConfirmation.impact.uploadAttemptsDetached > 0
                  || serviceDetachConfirmation.impact.assignmentsRemoved > 0
                  || serviceDetachConfirmation.impact.progressRowsRemoved > 0) && (
                  <p className="text-xs text-amber-800 dark:text-amber-200">
                    Linked records becoming shoot-level: {[
                      serviceDetachConfirmation.impact.filesDetached > 0
                        ? `${serviceDetachConfirmation.impact.filesDetached} file(s)`
                        : null,
                      serviceDetachConfirmation.impact.albumsDetached > 0
                        ? `${serviceDetachConfirmation.impact.albumsDetached} album(s)`
                        : null,
                      serviceDetachConfirmation.impact.uploadAttemptsDetached > 0
                        ? `${serviceDetachConfirmation.impact.uploadAttemptsDetached} upload attempt(s)`
                        : null,
                    ].filter(Boolean).join(', ') || 'none'}.{' '}
                    {serviceDetachConfirmation.impact.assignmentsRemoved > 0
                      ? `${serviceDetachConfirmation.impact.assignmentsRemoved} assignment(s) and `
                      : ''}
                    {serviceDetachConfirmation.impact.progressRowsRemoved > 0
                      ? `${serviceDetachConfirmation.impact.progressRowsRemoved} workflow progress row(s) will be removed.`
                      : serviceDetachConfirmation.impact.assignmentsRemoved > 0
                        ? 'their service workflow state will be removed.'
                        : ''}
                  </p>
                )}
              </div>
            )}
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
              <div>
                <p className="text-sm font-medium">Client</p>
                <p className="text-xs text-muted-foreground">
                  {shoot?.client?.email || 'No client email on file'}
                </p>
              </div>
              <Checkbox
                checked={notifyClientOnSave}
                onCheckedChange={(value) => setNotifyClientOnSave(Boolean(value))}
                disabled={!canNotifyClient}
              />
            </div>
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3" data-testid="confirm-update-photographers">
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  {notifyPhotographers.length > 1 ? 'Photographers' : 'Photographer'}
                  {recipientsQuery.isFetching ? '…' : ''}
                </p>
                <p className="text-xs text-muted-foreground break-words">
                  {notifyPhotographers.length > 0
                    ? notifyPhotographers
                        .map((person) => {
                          const contact = person.email?.trim();
                          return contact ? `${person.name || 'Photographer'} (${contact})` : person.name || 'Photographer';
                        })
                        .join(', ')
                    : 'No photographer email on file'}
                </p>
              </div>
              <Checkbox
                checked={notifyPhotographerOnSave}
                onCheckedChange={(value) => setNotifyPhotographerOnSave(Boolean(value))}
                disabled={!canNotifyPhotographer && notifyPhotographers.length === 0}
              />
            </div>
          </div>
          )}
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setIsSaveConfirmOpen(false);
                setPendingUpdates(null);
                setServiceDetachConfirmation(null);
              }}
            >
              Cancel
            </Button>
            <Button onClick={handleConfirmSave} disabled={isSavingChanges || !pendingUpdates}>
              {isSavingChanges ? (
                <>
                  <Loader2 aria-hidden="true" className="h-4 w-4 mr-2" />
                  Saving...
                </>
              ) : (
                serviceDetachConfirmation ? 'Confirm removal & save' : 'Save changes'
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isCancellationFeeDialogOpen} onOpenChange={setIsCancellationFeeDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Cancellation Fee Notice</DialogTitle>
            <DialogDescription>
              {isClientCancellationFeeNotice
                ? 'You are trying to cancel a scheduled shoot within 4 hours of the shoot time or outside the free cancellation period. A cancellation fee of $60 may be applied.'
                : 'This shoot is scheduled within 3-4 hours. A cancellation fee of $60 may apply.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-800 rounded-lg p-4">
              <p className="text-sm text-amber-800 dark:text-amber-200">
                <strong>Notice:</strong> {isClientCancellationFeeNotice
                  ? 'Your cancellation request will be sent to admin or your sales representative for approval before the shoot is cancelled.'
                  : 'This shoot is scheduled within 3-4 hours. According to our policy, a cancellation fee of $60 may be charged.'}
              </p>
            </div>
            {!isClientCancellationFeeNotice && (
              <div className="space-y-2">
                <Label htmlFor="addCancellationFee">Add cancellation fee to invoice?</Label>
                <div className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id="addCancellationFee"
                    checked={shouldAddCancellationFee}
                    onChange={(e) => setShouldAddCancellationFee(e.target.checked)}
                    className="h-4 w-4 rounded border-gray-300 text-amber-600 focus:ring-amber-500"
                  />
                  <Label htmlFor="addCancellationFee" className="text-sm font-normal cursor-pointer">
                    Yes, add $60 cancellation fee to the invoice
                  </Label>
                </div>
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setIsCancellationFeeDialogOpen(false);
                setShouldAddCancellationFee(false);
                setPendingAction(null);
              }}
            >
              Cancel
            </Button>
            <Button onClick={handleCancellationFeeConfirm} className="bg-amber-600 hover:bg-amber-700">
              Continue
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isOnHoldDialogOpen} onOpenChange={(open) => { if (!isPuttingOnHold) setIsOnHoldDialogOpen(open); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>{holdDialogTitle}</DialogTitle>
            <DialogDescription>{holdDialogDescription}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="onHoldReason">Reason <span className="text-destructive">*</span></Label>
              <Textarea
                id="onHoldReason"
                disabled={isPuttingOnHold}
                placeholder="Enter the reason for putting this shoot on hold..."
                value={onHoldReason}
                onChange={(e) => setOnHoldReason(e.target.value)}
                rows={4}
                className="resize-none"
              />
            </div>
            {!isClient && <HoldNotificationFields options={holdNotifications} disabled={isPuttingOnHold} />}
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              disabled={isPuttingOnHold}
              onClick={() => {
                setIsOnHoldDialogOpen(false);
                setOnHoldReason('');
              }}
            >
              Cancel
            </Button>
            <Button onClick={handleMarkOnHold} disabled={!onHoldReason.trim() || isPuttingOnHold} className="bg-amber-600 hover:bg-amber-700">
              <PauseCircle className="h-4 w-4 mr-2" />
              {holdSubmitLabel}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={isCancelShootDialogOpen}
        onOpenChange={(open) => {
          setIsCancelShootDialogOpen(open);
          if (!open) {
            setCancelShootReason('');
            setCancelWithoutNotification(false);
            setShouldAddCancellationFee(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>{cancelDialogTitle}</DialogTitle>
            <DialogDescription>{cancelDialogNotice}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800 rounded-lg p-4">
              <p className="text-sm text-red-800 dark:text-red-200">
                <strong>Warning:</strong> {isDelivered
                  ? 'This action cannot be undone. The shoot and all associated files will be permanently deleted.'
                  : isClient
                    ? 'Your request will be processed immediately for unapproved shoots, or sent for admin review for scheduled shoots.'
                    : cancelWithoutNotification
                      ? 'This action cannot be undone. The shoot will be marked as cancelled without sending email or dashboard notifications.'
                      : 'This action cannot be undone. The shoot will be marked as cancelled and the client will be notified.'}
              </p>
            </div>
            {!isDelivered && (
              <div className="space-y-2">
                <Label htmlFor="cancelShootReason">{isClient ? 'Reason' : 'Reason (optional)'}</Label>
                <Textarea
                  id="cancelShootReason"
                  placeholder={isClient ? 'Tell us why you want to cancel this shoot...' : 'Enter the reason for cancelling this shoot...'}
                  value={cancelShootReason}
                  onChange={(e) => setCancelShootReason(e.target.value)}
                  rows={4}
                  className="resize-none"
                />
              </div>
            )}
            {!isDelivered && !isClient && isWithinCancellationFeeWindow && (
              <div className="space-y-2">
                <Label htmlFor="addCancellationFeeCancelDialog">Add cancellation fee to invoice?</Label>
                <div className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id="addCancellationFeeCancelDialog"
                    checked={shouldAddCancellationFee}
                    onChange={(e) => setShouldAddCancellationFee(e.target.checked)}
                    className="h-4 w-4 rounded border-gray-300 text-red-600 focus:ring-red-500"
                  />
                  <Label htmlFor="addCancellationFeeCancelDialog" className="text-sm font-normal cursor-pointer">
                    Yes, add $60 cancellation fee to the invoice
                  </Label>
                </div>
              </div>
            )}
            {showSilentCancelOption && (
              <div className="rounded-lg border border-border/70 bg-muted/30 p-3">
                <div className="flex items-start gap-3">
                  <Checkbox
                    id="cancelWithoutNotification"
                    checked={cancelWithoutNotification}
                    onCheckedChange={(checked) => setCancelWithoutNotification(checked === true)}
                    className="mt-0.5"
                  />
                  <div className="space-y-1">
                    <Label htmlFor="cancelWithoutNotification" className="text-sm font-medium cursor-pointer">
                      Cancel without notification
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      Do not send cancellation emails, dashboard notifications, or cancellation automations.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setIsCancelShootDialogOpen(false);
                setCancelShootReason('');
                setCancelWithoutNotification(false);
                setShouldAddCancellationFee(false);
              }}
              disabled={isCancellingShoot}
            >
              Keep Shoot
            </Button>
            <Button onClick={handleCancelShoot} disabled={isCancellingShoot} className="bg-red-600 hover:bg-red-700">
              {isCancellingShoot ? (
                <>
                  <Loader2 aria-hidden="true" className="h-4 w-4 mr-2" />
                  {isDelivered ? 'Deleting...' : 'Cancelling...'}
                </>
              ) : (
                <>
                  <XCircle className="h-4 w-4 mr-2" />
                  {cancelSubmitLabel}
                </>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <ShootDownloadCenterDialog
        shoot={shoot}
        open={isDownloadDialogOpen}
        isDownloading={isDownloading}
        downloadStatusMessage={downloadStatusMessage}
        isClient={isClient}
        canDownloadWholeShoot={canClientDownloadWholeShoot}
        canAccessTours={canClientAccessTours}
        onOpenChange={setIsDownloadDialogOpen}
        onDownloadArchive={handleDownloadMedia}
        onDownloadFile={handleDownloadFile}
      />

      {isApprovalModalOpen && shoot && (
        <ShootApprovalModal
          isOpen={isApprovalModalOpen}
          onClose={() => setIsApprovalModalOpen(false)}
          shootId={shoot.id}
          shootAddress={shoot.location?.address || ''}
          currentScheduledAt={shoot.scheduledDate}
          onApproved={() => {
            setIsApprovalModalOpen(false);
            onShootUpdate?.();
            onClose();
          }}
          photographers={photographers}
        />
      )}

      {isDeclineModalOpen && shoot && (
        <ShootDeclineModal
          isOpen={isDeclineModalOpen}
          onClose={() => setIsDeclineModalOpen(false)}
          shootId={shoot.id}
          shootAddress={shoot.location?.address || ''}
          onDeclined={() => {
            setIsDeclineModalOpen(false);
            onShootUpdate?.();
            onClose();
          }}
        />
      )}

      {isInvoiceDialogOpen && selectedInvoice && (
        <Suspense fallback={null}>
          <LazyInvoiceViewDialog
            isOpen={isInvoiceDialogOpen}
            onClose={() => {
              setIsInvoiceDialogOpen(false);
              setSelectedInvoice(null);
            }}
            invoice={selectedInvoice}
          />
        </Suspense>
      )}

      <BrightMlsImportDialog
        redirectUrl={brightMlsRedirectUrl}
        onRedirectUrlChange={setBrightMlsRedirectUrl}
      />

      <MmmPunchoutDialog
        open={isMmmDialogOpen}
        isLaunching={isStartingMmmPunchout}
        redirectUrl={mmmDialogRedirectUrl}
        errorMessage={mmmDialogError}
        shootId={shoot?.id ?? null}
        onStartSession={handleStartMmmPunchout}
        onOpenChange={(open) => {
          setIsMmmDialogOpen(open);
          if (!open) {
            setMmmDialogError(null);
          }
        }}
      />
    </>
  );
}
