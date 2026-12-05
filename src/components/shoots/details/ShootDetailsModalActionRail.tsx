import React from 'react';
import type { ShootData } from '@/types/shoots';
import { ShootGuestShareButton } from '@/components/shoots/sharing/ShootGuestShareButton';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { blurActiveElement } from '../dialogFocusUtils';
import { OverflowRevealAddressTitle } from './OverflowRevealAddressTitle';
import { Check, Copy, DollarSign, Download, Edit, Camera, FileText, Images, MessageCircle, MoreVertical, PauseCircle, Pencil, PlayCircle, Printer, Save, Send, Share2, Settings, Sparkles, Upload, X, XCircle } from 'lucide-react';
import { InlineSpinner as Loader2 } from '@/components/ui/inline-spinner';

type VisibleTabId =
  | 'overview'
  | 'notes'
  | 'issues'
  | 'tours'
  | 'settings'
  | 'activity'
  | 'media';


const getModalTabIcon = (tabId: string) => {
  switch (tabId) {
    case 'overview':
      return Camera;
    case 'media':
      return Images;
    case 'notes':
      return FileText;
    case 'issues':
      return MessageCircle;
    case 'tours':
      return Camera;
    case 'settings':
      return Settings;
    case 'activity':
      return FileText;
    default:
      return FileText;
  }
};

interface ShootDetailsModalActionRailProps {
  shoot?: ShootData;
  shootAddress: string;
  statusBadge: React.ReactNode;
  isEditMode: boolean;
  editActions: { save: () => void; cancel: () => void } | null;
  isSavingChanges: boolean;
  isAdminOrRep: boolean;
  isRequestedStatus: boolean;
  canAdminEdit: boolean;
  canManageBooking?: boolean;
  canReviewRequests?: boolean;
  canApproveRequest?: boolean;
  isScheduledOrOnHold: boolean;
  canUserPutOnHold: boolean;
  canResumeFromHold: boolean;
  canCancelShoot: boolean;
  canSendToEditing: boolean;
  canApproveEditingReview?: boolean;
  canFinalise: boolean;
  canStartMmmPunchout: boolean;
  showMmmPunchoutButtons: boolean;
  mmmRedirectUrl: string | null;
  isDelivered: boolean;
  isAdmin: boolean;
  isEditingManager: boolean;
  isClient: boolean;
  isEditor: boolean;
  isPhotographer: boolean;
  canClientDownload: boolean;
  isGeneratingShareLink: boolean;
  isStartingMmmPunchout: boolean;
  isSendingToEditing?: boolean;
  isApprovingEditingReview?: boolean;
  isFinalising?: boolean;
  rawFileCount: number;
  editedMediaCount: number;
  activeMediaDisplayTab: 'uploaded' | 'edited';
  selectedFileIds: string[];
  isPublishingToBrightMls: boolean;
  /** Market-gated, resolved by the parent so both rails agree. */
  showPublishToBrightMls: boolean;
  holdActionLabel: string;
  cancelActionLabel: string;
  isMobileActionsOpen: boolean;
  setIsMobileActionsOpen: (open: boolean) => void;
  canSendManualNotification: boolean;
  canMarkPaid?: boolean;
  onMarkPaid?: () => void;
  canProcessPayment?: boolean;
  onProcessPayment?: () => void;
  canShowInvoice?: boolean;
  onShowInvoice?: () => void;
  canOpenAiEdit?: boolean;
  handleOpenAiEdit?: () => void;
  aiEditLabel?: string;
  onRenameMedia?: () => void;
  onOpenManualNotification: () => void;
  setIsApprovalModalOpen: (open: boolean) => void;
  setIsDeclineModalOpen: (open: boolean) => void;
  setIsEditMode: (open: boolean) => void;
  setIsDownloadDialogOpen: (open: boolean) => void;

  handleMarkOnHoldClick: () => void;
  handleResumeFromHold: () => void;
  handleCancelShootClick: () => void;
  handleSendToEditing: () => void;
  handleApproveEditingReview?: () => void;
  handleFinalise: () => void;
  handleDownloadMedia: (size: 'original' | 'small') => void | Promise<void>;
  handleSendToBrightMls: () => void;
  handleOpenMmm: () => void;
  handleStartMmmPunchout: () => Promise<void>;
  handleEditorDownloadRaw: () => void | Promise<void>;
  handleUploadEdits: () => void;
  handleGenerateShareLink: () => void;
  onClose: () => void;
}

export function ShootDetailsModalActionRail({
  shoot,
  shootAddress,
  statusBadge,
  isEditMode,
  editActions,
  isSavingChanges,
  isAdminOrRep,
  isRequestedStatus,
  canAdminEdit,
  canManageBooking = false,
  canReviewRequests = false,
  canApproveRequest = false,
  isScheduledOrOnHold,
  canUserPutOnHold,
  canResumeFromHold,
  canCancelShoot,
  canSendToEditing,
  canApproveEditingReview = false,
  canFinalise,
  canStartMmmPunchout,
  showMmmPunchoutButtons,
  mmmRedirectUrl,
  isDelivered,
  isAdmin,
  isEditingManager,
  isClient,
  isEditor,
  isPhotographer,
  canClientDownload,
  isGeneratingShareLink,
  isStartingMmmPunchout,
  isSendingToEditing = false,
  isApprovingEditingReview = false,
  isFinalising = false,
  rawFileCount,
  editedMediaCount,
  activeMediaDisplayTab,
  selectedFileIds,
  isPublishingToBrightMls,
  showPublishToBrightMls,
  holdActionLabel,
  cancelActionLabel,
  isMobileActionsOpen,
  setIsMobileActionsOpen,
  canSendManualNotification,
  canMarkPaid = false,
  onMarkPaid,
  canProcessPayment = false,
  onProcessPayment,
  canShowInvoice = false,
  onShowInvoice,
  canOpenAiEdit = false,
  handleOpenAiEdit,
  aiEditLabel = 'AI Studio',
  onRenameMedia,
  onOpenManualNotification,
  setIsApprovalModalOpen,
  setIsDeclineModalOpen,
  setIsEditMode,
  setIsDownloadDialogOpen,

  handleMarkOnHoldClick,
  handleResumeFromHold,
  handleCancelShootClick,
  handleSendToEditing,
  handleApproveEditingReview,
  handleFinalise,
  handleDownloadMedia,
  handleSendToBrightMls,
  handleOpenMmm,
  handleStartMmmPunchout,
  handleEditorDownloadRaw,
  handleUploadEdits,
  handleGenerateShareLink,
  onClose,
}: ShootDetailsModalActionRailProps) {
  const canEditBooking = canAdminEdit && canManageBooking;
  const [activeDownloadControl, setActiveDownloadControl] = React.useState<
    'photographer_raw' | 'editor_raw' | 'progress' | null
  >(null);
  const downloadControlBusy = React.useRef(false);
  const runDownloadControl = React.useCallback(
    (control: 'photographer_raw' | 'editor_raw' | 'progress', action: () => void | Promise<void>) => {
      if (downloadControlBusy.current) return;
      downloadControlBusy.current = true;
      setActiveDownloadControl(control);
      void Promise.resolve().then(action).finally(() => {
        downloadControlBusy.current = false;
        setActiveDownloadControl((current) => current === control ? null : current);
      });
    },
    [],
  );
  const handleProgressMediaDownload = () => activeMediaDisplayTab === 'edited'
    ? handleDownloadMedia('original')
    : handleEditorDownloadRaw();
  const hasRawDownloadSelection = rawFileCount > 0 || selectedFileIds.length > 0;
  const canOpenDeliveredDownloadDialog =
    !isEditor &&
    !isPhotographer &&
    (shoot?.has_released_delivery_attachments === true ||
      ((isDelivered || (isClient && canClientDownload) || (!isClient && editedMediaCount > 0)) && (!isClient || canClientDownload)));
  const canPrivilegedProgressDownload =
    !canOpenDeliveredDownloadDialog &&
    !isDelivered &&
    (isAdmin || isEditingManager) &&
    !isEditor &&
    !isPhotographer &&
    !isClient &&
    (
      (activeMediaDisplayTab === 'uploaded' && hasRawDownloadSelection) ||
      (activeMediaDisplayTab === 'edited' && editedMediaCount > 0)
    );
  const isProgressDownloadDisabled =
    activeDownloadControl === 'progress' ||
    (activeMediaDisplayTab === 'uploaded'
      ? !hasRawDownloadSelection
      : editedMediaCount === 0);
  const isEditorDownloadDisabled =
    activeDownloadControl === 'editor_raw' || ((activeMediaDisplayTab === 'edited' ? editedMediaCount : rawFileCount) === 0 && selectedFileIds.length === 0);
  const isEditorShareDisabled =
    isGeneratingShareLink || (rawFileCount === 0 && selectedFileIds.length === 0);

  return (
    <>
      <div className="shoot-details-overview-actions hidden shootDesktop:flex absolute top-4 z-[80] flex-col items-end right-16 max-w-[calc(100%-6rem)]">
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {isEditMode ? (
            <>
              <Button
                variant="default"
                size="sm"
                className="h-8 text-xs px-3"
                onClick={() => editActions?.save()}
                disabled={!editActions || isSavingChanges}
              >
                {isSavingChanges ? (
                  <>
                    <Loader2 aria-hidden="true" className="h-3.5 w-3.5 mr-1.5" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="h-3.5 w-3.5 mr-1.5" />
                    Save Changes
                  </>
                )}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs px-3"
                onClick={() => editActions?.cancel()}
                disabled={!editActions || isSavingChanges}
              >
                Cancel
              </Button>
            </>
          ) : (
            <>
              {isRequestedStatus && (
                <>
                  {canApproveRequest && <Button
                    variant="default"
                    size="sm"
                    className="h-7 text-xs px-3 bg-green-600 hover:bg-green-700 text-white"
                    onClick={() => {
                      blurActiveElement();
                      setIsApprovalModalOpen(true);
                    }}
                  >
                    <Check className="h-3 w-3 mr-1" />
                    <span>Approve</span>
                  </Button>}
                  {canReviewRequests && <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs px-3 text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
                    onClick={() => {
                      blurActiveElement();
                      setIsDeclineModalOpen(true);
                    }}
                  >
                    <X className="h-3 w-3 mr-1" />
                    <span>Decline</span>
                  </Button>}
                  {canEditBooking && <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs px-3"
                    onClick={() => setIsEditMode(true)}
                  >
                    <Edit className="h-3 w-3 mr-1" />
                    <span>Modify</span>
                  </Button>}
                </>
              )}
              {canEditBooking && !isRequestedStatus && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs px-3 bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:hover:bg-blue-900 dark:text-blue-300 dark:border-blue-800"
                  onClick={() => setIsEditMode(true)}
                >
                  <Edit className="h-3 w-3 mr-1" />
                  <span>Edit</span>
                </Button>
              )}
              {!isEditMode && canUserPutOnHold && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs px-3 bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:hover:bg-amber-900 dark:text-amber-300 dark:border-amber-800"
                  onClick={handleMarkOnHoldClick}
                >
                  <PauseCircle className="h-3 w-3 mr-1" />
                  <span>{holdActionLabel}</span>
                </Button>
              )}
              {/* Downloads and Bright MLS sit up here because they are the two
                  actions clients reach for constantly, and eyes go to the top of
                  the panel. Delete and Print Marketing moved to the bottom rail. */}
              {shoot && <ShootGuestShareButton shoot={shoot} className="h-7 px-3 text-xs" />}
              {canOpenDeliveredDownloadDialog && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs px-3 bg-green-50 hover:bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:hover:bg-green-900 dark:text-green-300 dark:border-green-800"
                  onClick={() => {
                    blurActiveElement();
                    setIsDownloadDialogOpen(true);
                  }}
                >
                  <Download className="h-3 w-3 mr-1" />
                  <span>Downloads</span>
                </Button>
              )}
              {canPrivilegedProgressDownload && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs px-3 bg-green-50 hover:bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:hover:bg-green-900 dark:text-green-300 dark:border-green-800"
                  onClick={() => runDownloadControl('progress', handleProgressMediaDownload)}
                  disabled={isProgressDownloadDisabled}
                  aria-busy={activeDownloadControl === 'progress'}
                >
                  {activeDownloadControl === 'progress' ? (
                    <Loader2 aria-hidden="true" className="h-3 w-3 mr-1" />
                  ) : (
                    <Download className="h-3 w-3 mr-1" />
                  )}
                  <span>{activeDownloadControl === 'progress' ? 'Downloading…' : 'Downloads'}</span>
                </Button>
              )}
              {showPublishToBrightMls && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-auto p-0 hover:bg-transparent"
                  onClick={handleSendToBrightMls}
                  disabled={isPublishingToBrightMls}
                >
                  {isPublishingToBrightMls ? (
                    <span className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                      <Loader2 aria-hidden="true" className="h-3 w-3" />
                      Sending...
                    </span>
                  ) : (
                    <img
                      src="/brightmls-media-sync-button.svg"
                      alt="Publish to Bright MLS"
                      className="h-7 w-auto rounded-full"
                    />
                  )}
                </Button>
              )}
              {isDelivered && isPhotographer && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs px-3 bg-green-50 hover:bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:hover:bg-green-900 dark:text-green-300 dark:border-green-800"
                  onClick={() => runDownloadControl('photographer_raw', () => handleDownloadMedia('original'))}
                  disabled={activeDownloadControl === 'photographer_raw'}
                  aria-busy={activeDownloadControl === 'photographer_raw'}
                >
                  {activeDownloadControl === 'photographer_raw' ? (
                    <Loader2 aria-hidden="true" className="h-3 w-3 mr-1" />
                  ) : (
                    <Download className="h-3 w-3 mr-1" />
                  )}
                  <span>{activeDownloadControl === 'photographer_raw' ? 'Downloading…' : 'Download RAW'}</span>
                </Button>
              )}
              {isEditor && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 px-3 text-xs"
                    onClick={handleUploadEdits}
                  >
                    <Upload className="mr-1 h-3 w-3" />
                    <span>Upload edits</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs px-3 bg-green-50 hover:bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:hover:bg-green-900 dark:text-green-300 dark:border-green-800"
                    onClick={() => runDownloadControl('editor_raw', handleProgressMediaDownload)}
                    disabled={isEditorDownloadDisabled}
                    aria-busy={activeDownloadControl === 'editor_raw'}
                  >
                    {activeDownloadControl === 'editor_raw' ? (
                      <Loader2 aria-hidden="true" className="h-3 w-3 mr-1" />
                    ) : (
                      <Download className="h-3 w-3 mr-1" />
                    )}
                    <span>{activeDownloadControl === 'editor_raw' ? 'Downloading…' : 'Download'}</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs px-3 bg-purple-50 hover:bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-950 dark:hover:bg-purple-900 dark:text-purple-300 dark:border-purple-800"
                    onClick={handleGenerateShareLink}
                    disabled={isEditorShareDisabled}
                  >
                    <Share2 className="h-3 w-3 mr-1" />
                    <span>{isGeneratingShareLink ? 'Generating...' : 'Share Link'}</span>
                  </Button>
                </>
              )}
            </>
          )}
        </div>
      </div>

{isMobileActionsOpen ? (
            <Drawer open={isMobileActionsOpen} onOpenChange={setIsMobileActionsOpen} shouldScaleBackground={false}>
        <DrawerContent className="z-[80] max-h-[85dvh] overflow-hidden shootDesktop:hidden [&>div:first-child]:shrink-0">
          <DrawerHeader className="shrink-0 pb-2 text-left">
            <DrawerTitle className="text-base">Actions</DrawerTitle>
            <DrawerDescription asChild>
              <div className="text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span>{shootAddress || 'Shoot'}</span>
                  {statusBadge}
                </span>
              </div>
            </DrawerDescription>
          </DrawerHeader>
          <div className="min-h-0 overflow-y-auto overscroll-contain px-3 pb-3 space-y-1">
            {onRenameMedia && !isEditMode && !isRequestedStatus && (
              <button
                className="flex items-center gap-3 w-full rounded-xl px-3 py-3 text-sm font-medium hover:bg-muted transition-colors"
                onClick={() => {
                  setIsMobileActionsOpen(false);
                  onRenameMedia();
                }}
              >
                <div className="flex items-center justify-center h-9 w-9 rounded-full bg-primary/10">
                  <Pencil className="h-4 w-4 text-primary" />
                </div>
                Rename selected files
              </button>
            )}
            {canOpenAiEdit && handleOpenAiEdit && !isEditMode && !isRequestedStatus && (
              <button
                className="flex items-center gap-3 w-full rounded-xl px-3 py-3 text-sm font-medium hover:bg-muted transition-colors"
                onClick={() => {
                  setIsMobileActionsOpen(false);
                  handleOpenAiEdit();
                }}
              >
                <div className="flex items-center justify-center h-9 w-9 rounded-full bg-primary/10">
                  <Sparkles className="h-4 w-4 text-primary" />
                </div>
                {aiEditLabel}
              </button>
            )}
            {canEditBooking && !isEditMode && !isRequestedStatus && (
              <button
                className="flex items-center gap-3 w-full rounded-xl px-3 py-3 text-sm font-medium hover:bg-muted transition-colors"
                onClick={() => {
                  setIsMobileActionsOpen(false);
                  setIsEditMode(true);
                }}
              >
                <div className="flex items-center justify-center h-9 w-9 rounded-full bg-blue-100 dark:bg-blue-900/40">
                  <Edit className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                </div>
                Edit shoot
              </button>
            )}
            {canSendManualNotification && !isEditMode && (
              <button
                className="flex items-center gap-3 w-full rounded-xl px-3 py-3 text-sm font-medium hover:bg-muted transition-colors"
                onClick={() => {
                  setIsMobileActionsOpen(false);
                  onOpenManualNotification();
                }}
              >
                <div className="flex items-center justify-center h-9 w-9 rounded-full bg-blue-100 dark:bg-blue-900/40">
                  <Send className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                </div>
                Notify
              </button>
            )}
            {canUserPutOnHold && !isEditMode && (
              <button
                className="flex items-center gap-3 w-full rounded-xl px-3 py-3 text-sm font-medium hover:bg-muted transition-colors"
                onClick={() => {
                  setIsMobileActionsOpen(false);
                  handleMarkOnHoldClick();
                }}
              >
                <div className="flex items-center justify-center h-9 w-9 rounded-full bg-amber-100 dark:bg-amber-900/40">
                  <PauseCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                </div>
                {holdActionLabel}
              </button>
            )}
            {canResumeFromHold && !isEditMode && (
              <button
                className="flex items-center gap-3 w-full rounded-xl px-3 py-3 text-sm font-medium hover:bg-muted transition-colors"
                onClick={() => {
                  setIsMobileActionsOpen(false);
                  handleResumeFromHold();
                }}
              >
                <div className="flex items-center justify-center h-9 w-9 rounded-full bg-green-100 dark:bg-green-900/40">
                  <PlayCircle className="h-4 w-4 text-green-600 dark:text-green-400" />
                </div>
                Resume from hold
              </button>
            )}
            {!isEditMode && canSendToEditing && (
              <button
                className="flex items-center gap-3 w-full rounded-xl px-3 py-3 text-sm font-medium hover:bg-muted transition-colors disabled:opacity-60"
                onClick={() => {
                  setIsMobileActionsOpen(false);
                  handleSendToEditing();
                }}
                disabled={isSendingToEditing}
              >
                <div className="flex items-center justify-center h-9 w-9 rounded-full bg-violet-100 dark:bg-violet-900/40">
                  {isSendingToEditing ? (
                    <Loader2 aria-hidden="true" className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                  ) : (
                    <Send className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                  )}
                </div>
                {isSendingToEditing ? 'Sending to Editing...' : 'Send to Editing'}
              </button>
            )}
            {canApproveEditingReview && !isEditMode && handleApproveEditingReview && (
              <button
                className="flex items-center gap-3 w-full rounded-xl px-3 py-3 text-sm font-medium hover:bg-muted transition-colors disabled:opacity-60"
                onClick={() => {
                  setIsMobileActionsOpen(false);
                  handleApproveEditingReview();
                }}
                disabled={isApprovingEditingReview}
              >
                <div className="flex items-center justify-center h-9 w-9 rounded-full bg-amber-100 dark:bg-amber-900/40">
                  {isApprovingEditingReview ? (
                    <Loader2 aria-hidden="true" className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  ) : (
                    <Check className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  )}
                </div>
                {isApprovingEditingReview ? 'Approving...' : 'Approve edits (mark Ready)'}
              </button>
            )}
            {canFinalise && !isEditMode && (
              <button
                className="flex items-center gap-3 w-full rounded-xl px-3 py-3 text-sm font-medium hover:bg-muted transition-colors disabled:opacity-60"
                onClick={() => {
                  setIsMobileActionsOpen(false);
                  handleFinalise();
                }}
                disabled={isFinalising}
              >
                <div className="flex items-center justify-center h-9 w-9 rounded-full bg-green-100 dark:bg-green-900/40">
                  {isFinalising ? (
                    <Loader2 aria-hidden="true" className="h-4 w-4 text-green-600 dark:text-green-400" />
                  ) : (
                    <Check className="h-4 w-4 text-green-600 dark:text-green-400" />
                  )}
                </div>
                {isFinalising ? 'Finalizing...' : 'Finalize shoot'}
              </button>
            )}
            {canCancelShoot && !isEditMode && (
              <button
                className="flex items-center gap-3 w-full rounded-xl px-3 py-3 text-sm font-medium text-destructive hover:bg-destructive/10 transition-colors"
                onClick={() => {
                  setIsMobileActionsOpen(false);
                  handleCancelShootClick();
                }}
              >
                <div className="flex items-center justify-center h-9 w-9 rounded-full bg-red-100 dark:bg-red-900/40">
                  <XCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
                </div>
                {cancelActionLabel}
              </button>
            )}
            {canMarkPaid && !isEditMode && onMarkPaid && (
              <button
                className="flex items-center gap-3 w-full rounded-xl px-3 py-3 text-sm font-medium hover:bg-muted transition-colors"
                onClick={() => {
                  setIsMobileActionsOpen(false);
                  onMarkPaid();
                }}
              >
                <div className="flex items-center justify-center h-9 w-9 rounded-full bg-emerald-100 dark:bg-emerald-900/40">
                  <DollarSign className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                Mark as Paid
              </button>
            )}
            {canProcessPayment && !isEditMode && onProcessPayment && (
              <button
                className="flex items-center gap-3 w-full rounded-xl px-3 py-3 text-sm font-medium hover:bg-muted transition-colors"
                onClick={() => {
                  setIsMobileActionsOpen(false);
                  onProcessPayment();
                }}
              >
                <div className="flex items-center justify-center h-9 w-9 rounded-full bg-orange-100 dark:bg-orange-900/40">
                  <DollarSign className="h-4 w-4 text-orange-600 dark:text-orange-400" />
                </div>
                Payment
              </button>
            )}
            {canOpenDeliveredDownloadDialog && !isEditMode && (
              <button
                className="flex items-center gap-3 w-full rounded-xl px-3 py-3 text-sm font-medium hover:bg-muted transition-colors"
                onClick={() => {
                  setIsMobileActionsOpen(false);
                  blurActiveElement();
                  setIsDownloadDialogOpen(true);
                }}
              >
                <div className="flex items-center justify-center h-9 w-9 rounded-full bg-green-100 dark:bg-green-900/40">
                  <Download className="h-4 w-4 text-green-600 dark:text-green-400" />
                </div>
                Downloads
              </button>
            )}
            {canShowInvoice && !isEditMode && onShowInvoice && (
              <button
                className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition-colors hover:bg-muted"
                onClick={() => {
                  setIsMobileActionsOpen(false);
                  blurActiveElement();
                  onShowInvoice();
                }}
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 dark:bg-blue-900/40">
                  <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                </div>
                Invoice
              </button>
            )}
            {showPublishToBrightMls && !isEditMode && (
              <button
                className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition-colors hover:bg-muted disabled:opacity-60"
                onClick={() => {
                  setIsMobileActionsOpen(false);
                  handleSendToBrightMls();
                }}
                disabled={isPublishingToBrightMls}
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 dark:bg-indigo-900/40">
                  {isPublishingToBrightMls ? (
                    <Loader2 aria-hidden="true" className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  ) : (
                    <Share2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  )}
                </div>
                Publish to Bright MLS
              </button>
            )}
            {canPrivilegedProgressDownload && !isEditMode && (
              <button
                className="flex items-center gap-3 w-full rounded-xl px-3 py-3 text-sm font-medium hover:bg-muted transition-colors"
                onClick={() => {
                  runDownloadControl('progress', handleProgressMediaDownload);
                }}
                disabled={isProgressDownloadDisabled}
                aria-busy={activeDownloadControl === 'progress'}
              >
                <div className="flex items-center justify-center h-9 w-9 rounded-full bg-green-100 dark:bg-green-900/40">
                  {activeDownloadControl === 'progress' ? (
                    <Loader2 aria-hidden="true" className="h-4 w-4 text-green-600 dark:text-green-400" />
                  ) : (
                    <Download className="h-4 w-4 text-green-600 dark:text-green-400" />
                  )}
                </div>
                {activeDownloadControl === 'progress' ? 'Downloading…' : 'Downloads'}
              </button>
            )}
            {showMmmPunchoutButtons && !isEditMode && canStartMmmPunchout && (
              <button
                className="flex items-center gap-3 w-full rounded-xl px-3 py-3 text-sm font-medium hover:bg-muted transition-colors disabled:opacity-60"
                onClick={() => {
                  setIsMobileActionsOpen(false);
                  void handleStartMmmPunchout();
                }}
                disabled={isStartingMmmPunchout}
              >
                <div className="flex items-center justify-center h-9 w-9 rounded-full bg-emerald-100 dark:bg-emerald-900/40">
                  {isStartingMmmPunchout ? (
                    <Loader2 aria-hidden="true" className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Printer className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  )}
                </div>
                {isStartingMmmPunchout ? 'Preparing print...' : 'Print Brochures & Marketing'}
              </button>
            )}
            {isEditor && !isEditMode && (
              <button
                className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition-colors hover:bg-muted"
                onClick={() => {
                  setIsMobileActionsOpen(false);
                  handleUploadEdits();
                }}
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 dark:bg-blue-900/40">
                  <Upload className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                </div>
                Upload edits
              </button>
            )}
            {isEditor && !isEditMode && (
              <button
                className="flex items-center gap-3 w-full rounded-xl px-3 py-3 text-sm font-medium hover:bg-muted transition-colors disabled:opacity-60"
                onClick={() => {
                  runDownloadControl('editor_raw', handleProgressMediaDownload);
                }}
                disabled={isEditorDownloadDisabled}
                aria-busy={activeDownloadControl === 'editor_raw'}
              >
                <div className="flex items-center justify-center h-9 w-9 rounded-full bg-green-100 dark:bg-green-900/40">
                  {activeDownloadControl === 'editor_raw' ? (
                    <Loader2 aria-hidden="true" className="h-4 w-4 text-green-600 dark:text-green-400" />
                  ) : (
                    <Download className="h-4 w-4 text-green-600 dark:text-green-400" />
                  )}
                </div>
                {activeDownloadControl === 'editor_raw' ? 'Downloading…' : 'Download'}
              </button>
            )}
            {isEditor && !isEditMode && (
              <button
                className="flex items-center gap-3 w-full rounded-xl px-3 py-3 text-sm font-medium hover:bg-muted transition-colors disabled:opacity-60"
                onClick={() => {
                  setIsMobileActionsOpen(false);
                  handleGenerateShareLink();
                }}
                disabled={isEditorShareDisabled}
              >
                <div className="flex items-center justify-center h-9 w-9 rounded-full bg-purple-100 dark:bg-purple-900/40">
                  <Share2 className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                </div>
                {isGeneratingShareLink ? 'Generating...' : 'Share Link'}
              </button>
            )}
          </div>
          <div className="shrink-0 px-3 pb-[calc(env(safe-area-inset-bottom,0px)+1rem)]">
            <Button variant="outline" className="w-full rounded-xl" onClick={() => setIsMobileActionsOpen(false)}>
              Cancel
            </Button>
          </div>
        </DrawerContent>
      </Drawer>
      ) : null}
    </>
  );
}

interface ShootDetailsModalHeaderProps {
  shoot?: ShootData;
  addressTitle: string;
  fullAddress?: string | null;
  createdByLabel: string | null;
  statusBadge: React.ReactNode;
  paymentBadge?: React.ReactNode;
  needsRawSubmission?: boolean;
  onOpenRawSubmission?: () => void;
  activeTab: VisibleTabId;
  visibleTabs: Array<{ id: string; label: string; disabled?: boolean }>;
  handleTabChange: (value: string) => void;
  setIsMobileActionsOpen: (open: boolean) => void;
  onClose: () => void;
  useDialogClose?: boolean;
}

export function ShootDetailsModalHeader({
  shoot,
  addressTitle,
  fullAddress,
  createdByLabel,
  statusBadge,
  paymentBadge,
  needsRawSubmission = false,
  onOpenRawSubmission,
  activeTab,
  visibleTabs,
  handleTabChange,
  setIsMobileActionsOpen,
  onClose,
  useDialogClose = false,
}: ShootDetailsModalHeaderProps) {
  const [isAddressCopied, setIsAddressCopied] = React.useState(false);

  const handleCopyAddress = async () => {
    const addressToCopy = fullAddress?.trim() || addressTitle;
    if (!addressToCopy) return;
    try {
      await navigator.clipboard.writeText(addressToCopy);
      setIsAddressCopied(true);
      window.setTimeout(() => setIsAddressCopied(false), 1200);
    } catch {
      setIsAddressCopied(false);
    }
  };

  return (
    <div className="shoot-details-overview-header z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85 flex-shrink-0">
      <div className="shoot-details-overview-header__main px-2 sm:px-4 pt-1.5 sm:pt-3 shootDesktop:pt-4 pb-1 sm:pb-1.5">
        <div className="flex items-start justify-between gap-2 shootDesktop:gap-4">
          <div className="flex-1 min-w-0 w-full shootDesktop:w-auto">
            <div className="shoot-details-overview-header__title flex min-w-0 items-center gap-1.5 shootDesktop:gap-3 mb-0.5 shootDesktop:mb-2">
              <div className="shoot-details-overview-header__address group/address flex min-w-0 flex-1 items-center gap-1.5">
                <OverflowRevealAddressTitle
                  compactAddress={addressTitle}
                  fullAddress={fullAddress}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 flex-shrink-0 rounded-full opacity-70 transition-opacity hover:opacity-100 focus-visible:opacity-100"
                  onClick={handleCopyAddress}
                  title="Copy full address"
                  aria-label="Copy full address"
                >
                  {isAddressCopied ? (
                    <Check className="h-3.5 w-3.5 text-green-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
                <div className="hidden shootDesktop:flex flex-shrink-0">{statusBadge}</div>
                {paymentBadge ? <div className="hidden shootDesktop:flex flex-shrink-0">{paymentBadge}</div> : null}
                {needsRawSubmission && onOpenRawSubmission ? (
                  <button
                    type="button"
                    onClick={onOpenRawSubmission}
                    className="hidden shootDesktop:inline-flex flex-shrink-0 items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-200"
                  >
                    <Upload className="h-3 w-3" />
                    Needs submission
                  </button>
                ) : null}
              </div>
              <div className="shootDesktop:hidden flex-shrink-0">{statusBadge}</div>
              {paymentBadge ? <div className="shootDesktop:hidden flex-shrink-0">{paymentBadge}</div> : null}
            </div>

            {createdByLabel && (
              <div className="hidden shootDesktop:flex text-[11px] text-muted-foreground text-left items-center gap-1.5">
                <span>Created by: {createdByLabel}</span>
              </div>
            )}
            {needsRawSubmission && onOpenRawSubmission ? (
              <button
                type="button"
                onClick={onOpenRawSubmission}
                className="shootDesktop:hidden inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-200"
              >
                <Upload className="h-3 w-3" />
                Needs submission
              </button>
            ) : null}
          </div>

          <div className="shootDesktop:hidden flex items-center gap-1.5">
            {shoot && <ShootGuestShareButton shoot={shoot} compact className="h-8 w-8 rounded-full sm:h-10 sm:w-10" />}
            <Button
              aria-label="More actions"
              variant="outline"
              size="icon"
              className="h-8 w-8 rounded-full sm:h-10 sm:w-10"
              onClick={() => {
                blurActiveElement();
                setIsMobileActionsOpen(true);
              }}
            >
              <MoreVertical className="h-4 w-4" />
            </Button>
            {!useDialogClose && (
              <Button aria-label="Close" variant="ghost" size="icon" className="h-8 w-8 rounded-full sm:h-10 sm:w-10" onClick={onClose}>
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

      </div>

      <div className="shoot-details-overview-header__tabs shootDesktop:hidden px-2 sm:px-4 pb-0.5 overflow-x-auto scrollbar-hide" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
        <div className="flex gap-0.5 rounded-lg bg-muted/50 p-0.5 min-w-max" role="tablist" aria-label="Shoot sections">
          {[...visibleTabs.filter((tab) => tab.id !== 'media').slice(0, 1), { id: 'media', label: 'Media' }, ...visibleTabs.filter((tab) => tab.id !== 'media').slice(1)].map((tab) => {
            const TabIcon = getModalTabIcon(tab.id);

            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => {
                  if (tab.disabled) {
                    return;
                  }

                  handleTabChange(tab.id);
                }}
                disabled={tab.disabled}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] sm:px-3 sm:py-2 sm:text-xs font-semibold transition whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-blue-600/10 text-blue-500 ring-1 ring-blue-500/50'
                    : tab.disabled
                      ? 'cursor-not-allowed text-muted-foreground/50'
                      : 'text-muted-foreground'
                }`}
              >
                <TabIcon className="h-3 w-3 shrink-0" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
