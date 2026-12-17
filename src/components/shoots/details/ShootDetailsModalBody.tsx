import { usePermission } from '@/hooks/usePermission';
import React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { CheckCircle, CheckSquare, Download, DollarSign as DollarSignIcon, FileText, Pencil, PlayCircle, Save, Printer, Send, Sparkles, Trash2, Upload as UploadIcon, XCircle } from 'lucide-react';
import { InlineSpinner as Loader2 } from '@/components/ui/inline-spinner';
import { ShootData } from '@/types/shoots';
import { WeatherInfo } from '@/services/weatherService';
import { blurActiveElement } from '../dialogFocusUtils';
import { ShootDetailsOverviewTab } from '../tabs/ShootDetailsOverviewTab';
import { ShootUnitScopeProvider } from '@/features/shoot-units/ShootUnitScope';
import { ShootDetailsPanelUnitChrome } from '@/features/shoot-units/ShootDetailsPanelUnitChrome';
import { ShootDetailsMediaTab } from '../tabs/ShootDetailsMediaTab';
import { ShootDetailsActivityLogTab, ShootDetailsIssuesTab, ShootDetailsNotesTab, ShootDetailsSettingsTab } from '../tabs/LazyShootDetailsTabs';
import type { VideoTourEditor } from '../tabs/tours/videoTourAccess';
import { ShootActionRequestBanner } from '@/components/shoots/ShootActionRequests';

const LazyShootDetailsTourTab = React.lazy(() =>
  import('../tabs/ShootDetailsTourTab').then((module) => ({
    default: module.ShootDetailsTourTab,
  })),
);

const LazyTourAnalyticsPanel = React.lazy(() =>
  import('../TourAnalyticsPanel').then((module) => ({
    default: module.TourAnalyticsPanel,
  })),
);

type VisibleTabId =
  | 'overview'
  | 'notes'
  | 'issues'
  | 'tours'
  | 'settings'
  | 'activity'
  | 'media';

interface ShootDetailsModalBodyProps {
  requestMediaFocus?: boolean;
  shoot: ShootData;
  activeTab: VisibleTabId;
  tourPanelRef?: React.Ref<HTMLDivElement>;
  activeMediaDisplayTab: 'uploaded' | 'edited';
  visibleTabs: Array<{ id: string; label: string; disabled?: boolean }>;
  currentUserRole: string;
  editorUser?: VideoTourEditor;
  weather: WeatherInfo | null;
  initialFocus?: 'schedule_assignments';
  isAdmin: boolean;
  isRep: boolean;
  isAdminOrRep: boolean;
  isPhotographer: boolean;
  isEditor: boolean;
  isClient: boolean;
  isEditingManager: boolean;
  isDelivered: boolean;
  shouldHideClientDetails: boolean;
  isRequestedStatus: boolean;
  isCancelledOrDeclined: boolean;
  isPaid: boolean;
  isClientReleaseLocked: boolean;
  isEditMode: boolean;
  isSavingChanges: boolean;
  editActions: { save: () => void; cancel: () => void } | null;
  isMediaExpanded: boolean;
  showTourAnalytics: boolean;
  canResumeFromHold: boolean;
  canSendToEditing: boolean;
  canApproveEditingReview?: boolean;
  canFinalise: boolean;
  canShowInvoiceButton: boolean;
  isLoadingInvoice: boolean;
  isSendingToEditing?: boolean;
  isApprovingEditingReview?: boolean;
  isFinalising?: boolean;
  // Delete and Print Marketing live in this rail now; Downloads and Bright MLS
  // sync moved to the top rail.
  canCancelShoot?: boolean;
  cancelActionLabel?: string;
  handleCancelShootClick?: () => void;
  showMmmPunchoutButtons?: boolean;
  canStartMmmPunchout?: boolean;
  isStartingMmmPunchout?: boolean;
  handleStartMmmPunchout?: () => Promise<void>;
  canSendManualNotification?: boolean;
  onOpenManualNotification?: () => void;
  canOpenAiEdit?: boolean;
  handleOpenAiEdit?: () => void;
  aiEditLabel?: string;
  onRenameMedia?: () => void;
  canSubmitRaw?: boolean;
  canSubmitEdits?: boolean;
  hasInflightUploads?: boolean;
  isSubmittingRaw?: boolean;
  isSubmittingEdits?: boolean;
  handleSubmitRaw?: () => void;
  handleSubmitEdits?: () => void;
  setShowTourAnalytics: (open: boolean) => void;
  setIsMediaExpanded: (open: boolean) => void;
  setActiveMediaDisplayTab: (tab: 'uploaded' | 'edited') => void;
  setSelectedFileIds: (ids: string[]) => void;
  setEditActions: (actions: { save: () => void; cancel: () => void } | null) => void;
  setIsMarkPaidDialogOpen: (open: boolean) => void;
  handleTabChange: (value: string) => void;
  handleProcessPayment: () => void;
  handleShowInvoice: () => void;
  handleResumeFromHold: () => void;
  handleSendToEditing: () => void;
  handleApproveEditingReview?: () => void;
  handleFinalise: () => void;
  handleSaveRequest: (updates: Partial<ShootData>, onTravelFailure?: (data: unknown) => void) => void;
  handleCancelEdit: () => void;
  refreshShootAndParent: () => Promise<ShootData | null>;
}

type RailIconActionProps = {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  busy?: boolean;
  tone?: 'default' | 'danger' | 'ai';
};

const RAIL_ICON_TONES: Record<NonNullable<RailIconActionProps['tone']>, string> = {
  default: 'border-blue-200 text-blue-700 hover:bg-blue-50 dark:border-blue-800 dark:text-blue-300 dark:hover:bg-blue-950',
  danger: 'border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950',
  ai: 'border-violet-200 text-violet-700 hover:bg-violet-50 dark:border-violet-800 dark:text-violet-300 dark:hover:bg-violet-950',
};

/**
 * A bottom-rail action that shows only its icon until hovered or focused.
 *
 * The label is rendered but hidden from assistive tech; the button carries the
 * same text as its accessible name, so it is announced while collapsed and not
 * announced twice when expanded. Focus expands it too, so the label is not
 * mouse-only.
 */
function RailIconAction({
  icon: Icon,
  label,
  onClick,
  disabled = false,
  busy = false,
  tone = 'default',
}: RailIconActionProps) {
  return (
    <Button
      variant="outline"
      size="sm"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`group h-8 px-2 text-xs ${RAIL_ICON_TONES[tone]}`}
    >
      {busy ? (
        <Loader2 aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      ) : (
        <Icon className="h-3.5 w-3.5 shrink-0" />
      )}
      <span
        aria-hidden="true"
        className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-200 group-hover:ml-1.5 group-hover:max-w-[10rem] group-hover:opacity-100 group-focus-visible:ml-1.5 group-focus-visible:max-w-[10rem] group-focus-visible:opacity-100 motion-reduce:transition-none"
      >
        {label}
      </span>
    </Button>
  );
}

export function ShootDetailsModalBody({
  shoot,
  activeTab,
  tourPanelRef,
  activeMediaDisplayTab,
  requestMediaFocus,
  visibleTabs,
  currentUserRole,
  editorUser,
  weather,
  initialFocus,
  isAdmin,
  isRep,
  isAdminOrRep,
  isPhotographer,
  isEditor,
  isClient,
  isEditingManager,
  isDelivered,
  shouldHideClientDetails,
  isRequestedStatus,
  isCancelledOrDeclined,
  isPaid,
  isClientReleaseLocked,
  isEditMode,
  isSavingChanges,
  editActions,
  isMediaExpanded,
  showTourAnalytics,
  canResumeFromHold,
  canSendToEditing,
  canApproveEditingReview = false,
  canFinalise,
  canShowInvoiceButton,
  isLoadingInvoice,
  isSendingToEditing = false,
  isApprovingEditingReview = false,
  isFinalising = false,
  canCancelShoot = false,
  cancelActionLabel = 'Cancel shoot',
  handleCancelShootClick,
  showMmmPunchoutButtons = false,
  canStartMmmPunchout = false,
  isStartingMmmPunchout = false,
  handleStartMmmPunchout,
  canSendManualNotification = false,
  onOpenManualNotification,
  canOpenAiEdit = false,
  handleOpenAiEdit,
  aiEditLabel = 'AI Studio',
  onRenameMedia,
  canSubmitRaw = false,
  canSubmitEdits = false,
  hasInflightUploads = false,
  isSubmittingRaw = false,
  isSubmittingEdits = false,
  handleSubmitRaw,
  handleSubmitEdits,
  setShowTourAnalytics,
  setIsMediaExpanded,
  setActiveMediaDisplayTab,
  setSelectedFileIds,
  setEditActions,
  setIsMarkPaidDialogOpen,
  handleTabChange,
  handleProcessPayment,
  handleShowInvoice,
  handleResumeFromHold,
  handleSendToEditing,
  handleApproveEditingReview,
  handleFinalise,
  handleSaveRequest,
  handleCancelEdit,
  refreshShootAndParent,
}: ShootDetailsModalBodyProps) {
  const { can } = usePermission();
  const [mediaRequest, setMediaRequest] = React.useState<import('../tabs/media/serviceMediaTarget').ServiceMediaRequest>();
  const canMarkPaid = can('payments', 'mark-paid');
  const showSubmitActions =
    activeTab === 'media' &&
    ((activeMediaDisplayTab === 'uploaded' && canSubmitRaw) ||
      (activeMediaDisplayTab === 'edited' && canSubmitEdits));
  // Desktop layout always renders the media panel on the right side (Media tab is
  // filtered out of visibleTabs on desktop), so the desktop submit gating only
  // depends on the active media-display sub-tab + permission flags.
  const showDesktopSubmitActions =
    (activeMediaDisplayTab === 'uploaded' && canSubmitRaw && !!handleSubmitRaw) ||
    (activeMediaDisplayTab === 'edited' && canSubmitEdits && !!handleSubmitEdits);
  // Downloads and Bright MLS sync moved to the top rail; this rail now carries
  // the destructive and lower-frequency actions.
  const showDesktopPrintAction = showMmmPunchoutButtons && canStartMmmPunchout;
  const showDesktopDeleteAction = canCancelShoot && Boolean(handleCancelShootClick);
  const isDeleteAction = cancelActionLabel.toLowerCase().startsWith('delete');
  const showDesktopNotifyAction = canSendManualNotification && Boolean(onOpenManualNotification);
  const showDesktopAiEditAction = canOpenAiEdit && !isRequestedStatus && Boolean(handleOpenAiEdit);
  const showMobileSubmitActions =
    !isEditMode &&
    !isRequestedStatus &&
    !isCancelledOrDeclined &&
    showSubmitActions;
  const showMobileEditActions = isEditMode && activeTab === 'overview';
  const showMobileFooter = showMobileSubmitActions || showMobileEditActions;
  // Keep the details pane populated when rotation reveals it beside the Media tab.
  const activeDetailsTab = activeTab === 'media' ? 'overview' : activeTab;

  return (
    <ShootUnitScopeProvider shoot={shoot}>
      <ShootActionRequestBanner shoot={shoot} className="mx-2 my-1.5 shrink-0 shootDesktop:mx-4" />
      <div className={`flex flex-1 min-h-0 flex-col shootDesktop:flex-row overflow-hidden ${showMobileFooter ? 'shoot-details-overview-body--with-footer pb-14' : 'pb-0'} shootDesktop:pb-0`}>
        <div
          className={`relative min-w-0 w-full shootDesktop:w-[37.5%] shootDesktop:max-w-[540px] border-r shootDesktop:border-r border-b shootDesktop:border-b-0 ${activeTab === 'media' ? 'hidden shootDesktop:flex' : 'flex'} flex-col shootDesktop:min-h-0 overflow-hidden bg-muted/30 flex-1 shootDesktop:flex-none`}
        >
          <div className="hidden shootDesktop:block px-2 shootDesktop:px-4 py-1.5 shootDesktop:py-2 border-b bg-background flex-shrink-0 overflow-x-auto">
            <Tabs value={activeDetailsTab} onValueChange={handleTabChange}>
              <TabsList aria-label="Shoot sections" className="w-max min-w-full justify-start h-7 shootDesktop:h-8 bg-transparent p-0">
                {visibleTabs.filter((tab) => tab.id !== 'media').map((tab) => (
                  <TabsTrigger
                    key={tab.id}
                    value={tab.id}
                    disabled={tab.disabled}
                    className="text-[11px] shootDesktop:text-xs px-2 shootDesktop:px-3 py-1 shootDesktop:py-1.5 h-7 shootDesktop:h-8 data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:rounded-none whitespace-nowrap"
                  >
                    {tab.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>

          <div
            className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-2 pb-0 shootDesktop:px-4 ${
              activeDetailsTab !== 'overview' && activeDetailsTab !== 'tours'
                ? 'pt-1 shootDesktop:pt-1.5 shootDesktop:pb-2.5'
                : 'pt-2 shootDesktop:py-2.5'
            }`}
          >
            {activeDetailsTab !== 'overview' && activeDetailsTab !== 'tours' && (
              <ShootDetailsPanelUnitChrome
                shoot={shoot}
                disabled={isEditMode || hasInflightUploads}
              />
            )}
            <Tabs value={activeDetailsTab} onValueChange={handleTabChange}>
              <TabsContent value="overview" className="mt-0">
                <ShootDetailsOverviewTab
                  onOpenMedia={target => {
                    if (target === 'tours') return handleTabChange('tours');
                    setMediaRequest({ shootId: String(shoot.id), target });
                    setActiveMediaDisplayTab('edited');
                    handleTabChange('media');
                  }}
                  isUnitSwitchDisabled={hasInflightUploads}
                  shoot={shoot}
                  isAdmin={isAdmin}
                  isRep={isRep}
                  isPhotographer={isPhotographer}
                  isEditor={isEditor}
                  isClient={isClient}
                  isClientReleaseLocked={isClientReleaseLocked}
                  shouldHideClientDetails={shouldHideClientDetails}
                  role={currentUserRole}
                  onShootUpdate={refreshShootAndParent}
                  weather={weather || null}
                  isEditMode={isEditMode}
                  onSave={handleSaveRequest}
                  onCancel={handleCancelEdit}
                  onRegisterEditActions={setEditActions}
                  initialFocus={initialFocus}
                />
              </TabsContent>

              <TabsContent value="notes" className="mt-0">
                <ShootDetailsNotesTab
                  shoot={shoot}
                  isAdmin={isAdmin}
                  isPhotographer={isPhotographer}
                  isEditor={isEditor}
                  role={currentUserRole}
                  onShootUpdate={refreshShootAndParent}
                />
              </TabsContent>

              <TabsContent value="issues" className="mt-0">
                <ShootDetailsIssuesTab
                  shoot={shoot}
                  isAdmin={isAdmin}
                  isPhotographer={isPhotographer}
                  isEditor={isEditor}
                  isClient={isClient}
                  role={currentUserRole}
                  onShootUpdate={refreshShootAndParent}
                />
              </TabsContent>

              {visibleTabs.some(tab => tab.id === 'tours' && !tab.disabled) && activeTab === 'tours' && (
                <TabsContent ref={tourPanelRef} value="tours" className="mt-0">
                  <React.Suspense fallback={null}>
                    <LazyShootDetailsTourTab
                      isUnitSwitchDisabled={isEditMode || hasInflightUploads}
                      shoot={shoot}
                      editorUser={editorUser}
                      isAdmin={isAdmin}
                      isRep={isRep}
                      isClient={isClient}
                      isClientReleaseLocked={isClientReleaseLocked}
                      onShootUpdate={refreshShootAndParent}
                      onShowAnalytics={isEditor ? undefined : () => setShowTourAnalytics(true)}
                    />
                  </React.Suspense>
                </TabsContent>
              )}
              {(isAdmin || isRep || isClient) && (
                <TabsContent value="settings" className="mt-0">
                  <ShootDetailsSettingsTab
                    shoot={shoot}
                    isAdmin={isAdmin}
                    isRep={isRep}
                    onShootUpdate={refreshShootAndParent}
                  />
                </TabsContent>
              )}
              {(isAdmin || isRep) && (
                <TabsContent value="activity" className="mt-0">
                  <ShootDetailsActivityLogTab
                    shoot={shoot}
                    isAdmin={isAdmin}
                    onShootUpdate={() => {
                      void refreshShootAndParent();
                    }}
                  />
                </TabsContent>
              )}
            </Tabs>
          </div>

          {!isCancelledOrDeclined && (isAdmin || isRep) && !isPhotographer && !isEditor && !isEditingManager && (
            (canMarkPaid && !isPaid) ||
            ((isAdmin || isRep) && !isPaid)
          ) && (
            <div className="hidden shootDesktop:block px-2 shootDesktop:px-4 py-2 border-t bg-background flex-shrink-0">
              <div className="hidden shootDesktop:flex gap-2 w-full">
                {canMarkPaid && !isPaid && (
                  <Button
                    variant="default"
                    size="sm"
                    className="flex-1 h-[36px] text-xs px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:hover:bg-emerald-900 dark:text-emerald-300 dark:border-emerald-800"
                    onClick={() => setIsMarkPaidDialogOpen(true)}
                  >
                    <DollarSignIcon className="h-3.5 w-3.5 mr-1.5" />
                    <span>Mark as Paid</span>
                  </Button>
                )}
                {(isAdmin || isRep) && !isPaid && (
                  <Button
                    variant="default"
                    size="sm"
                    className="flex-1 h-[36px] text-xs px-3 bg-orange-50 hover:bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-950 dark:hover:bg-orange-900 dark:text-orange-300 dark:border-orange-800"
                    onClick={handleProcessPayment}
                  >
                    <DollarSignIcon className="h-3.5 w-3.5 mr-1.5" />
                    <span>Process payment</span>
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>

        <div className={`${activeTab === 'media' ? 'flex' : 'hidden'} shootDesktop:hidden flex-1 min-h-0 flex-col bg-background`}>
          <div className="flex-1 min-h-0 overflow-y-auto px-2 pt-1">
            <ShootDetailsPanelUnitChrome
              shoot={shoot}
              disabled={isEditMode || hasInflightUploads}
            />
            <ShootDetailsMediaTab
              onPayNow={handleProcessPayment}
              shoot={shoot}
              isAdmin={isAdmin}
              isPhotographer={isPhotographer}
              isEditor={isEditor}
              isClient={isClient}
              isClientReleaseLocked={isClientReleaseLocked}
              role={currentUserRole}
              onShootUpdate={refreshShootAndParent}
              onSelectionChange={setSelectedFileIds}
              requestMediaFocus={requestMediaFocus}
              mediaRequest={mediaRequest}
              displayTab={activeMediaDisplayTab}
              onDisplayTabChange={setActiveMediaDisplayTab}
              isExpanded
            />
          </div>
        </div>

        <div className="hidden shootDesktop:flex min-w-0 min-h-0 flex-1 flex-col bg-background border-t shootDesktop:border-t-0">
          <div className="flex-1 min-h-0 overflow-y-auto px-2 shootDesktop:px-4">
            {showTourAnalytics ? (
              <React.Suspense fallback={null}>
                <LazyTourAnalyticsPanel shootId={shoot.id} onBack={() => setShowTourAnalytics(false)} />
              </React.Suspense>
            ) : (
              <ShootDetailsMediaTab
                onPayNow={handleProcessPayment}
                shoot={shoot}
                isAdmin={isAdmin}
                isPhotographer={isPhotographer}
                isEditor={isEditor}
                isClient={isClient}
                isClientReleaseLocked={isClientReleaseLocked}
                role={currentUserRole}
                onShootUpdate={refreshShootAndParent}
                onSelectionChange={setSelectedFileIds}
                requestMediaFocus={requestMediaFocus}
                mediaRequest={mediaRequest}
                displayTab={activeMediaDisplayTab}
                onDisplayTabChange={setActiveMediaDisplayTab}
                isExpanded={isMediaExpanded}
                onToggleExpand={() => setIsMediaExpanded(!isMediaExpanded)}
              />
            )}
          </div>
          {!isEditMode && !isRequestedStatus && !isCancelledOrDeclined && (canResumeFromHold || canSendToEditing || canApproveEditingReview || canFinalise || showDesktopSubmitActions || showDesktopDeleteAction || showDesktopPrintAction || showDesktopNotifyAction || showDesktopAiEditAction || Boolean(onRenameMedia) || (canShowInvoiceButton && !isPhotographer && !isEditor)) && (
            <div className="hidden shootDesktop:flex border-t bg-background/95 backdrop-blur px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-end gap-2 w-full">
                {/* Collapsed to icons: these stay reachable without competing
                    with the actions people use on every shoot, which now live in
                    the top rail. */}
                {onRenameMedia && (
                  <RailIconAction icon={Pencil} label="Rename" onClick={onRenameMedia} />
                )}
                {showDesktopDeleteAction && handleCancelShootClick && (
                  <RailIconAction
                    icon={isDeleteAction ? Trash2 : XCircle}
                    label={cancelActionLabel}
                    tone="danger"
                    onClick={handleCancelShootClick}
                  />
                )}
                {canSendManualNotification && onOpenManualNotification && (
                  <RailIconAction
                    icon={Send}
                    label="Notify"
                    onClick={() => {
                      blurActiveElement();
                      onOpenManualNotification();
                    }}
                  />
                )}
                {canOpenAiEdit && !isRequestedStatus && handleOpenAiEdit && (
                  <RailIconAction icon={Sparkles} label={aiEditLabel} tone="ai" onClick={handleOpenAiEdit} />
                )}
                {showMmmPunchoutButtons && canStartMmmPunchout && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:hover:bg-emerald-900 dark:text-emerald-300 dark:border-emerald-800"
                    onClick={() => {
                      void handleStartMmmPunchout?.();
                    }}
                    disabled={isStartingMmmPunchout}
                  >
                    {isStartingMmmPunchout ? (
                      <Loader2 aria-hidden="true" className="h-3.5 w-3.5 mr-1.5" />
                    ) : (
                      <Printer className="h-3.5 w-3.5 mr-1.5" />
                    )}
                    <span>{isStartingMmmPunchout ? 'Preparing...' : 'Print Marketing'}</span>
                  </Button>
                )}
                {(canShowInvoiceButton || (isAdmin && isPaid)) && !isPhotographer && !isEditor && (
                  <Button
                    variant="default"
                    size="sm"
                    className="h-8 text-xs px-3 bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:hover:bg-blue-900 dark:text-blue-300 dark:border-blue-800"
                    onClick={handleShowInvoice}
                    disabled={isLoadingInvoice}
                  >
                    {isLoadingInvoice ? (
                      <Loader2 aria-hidden="true" className="h-3.5 w-3.5 mr-1.5" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 mr-1.5" />
                    )}
                    <span>{isLoadingInvoice ? '...' : 'Invoice'}</span>
                  </Button>
                )}
                {activeMediaDisplayTab === 'uploaded' && canSubmitRaw && handleSubmitRaw && (
                  <Button
                    variant="default"
                    size="sm"
                    className="h-8 text-xs px-3 bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={handleSubmitRaw}
                    disabled={isSubmittingRaw || hasInflightUploads}
                  >
                    {isSubmittingRaw ? (
                      <Loader2 aria-hidden="true" className="h-3.5 w-3.5 mr-1.5" />
                    ) : (
                      <UploadIcon className="h-3.5 w-3.5 mr-1.5" />
                    )}
                    <span>{isSubmittingRaw ? 'Submitting…' : 'Submit Raw Files'}</span>
                  </Button>
                )}
                {activeMediaDisplayTab === 'edited' && canSubmitEdits && handleSubmitEdits && (
                  <Button
                    variant="default"
                    size="sm"
                    className="h-8 text-xs px-3 bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={handleSubmitEdits}
                    disabled={isSubmittingEdits || hasInflightUploads}
                  >
                    {isSubmittingEdits ? (
                      <Loader2 aria-hidden="true" className="h-3.5 w-3.5 mr-1.5" />
                    ) : (
                      <CheckSquare className="h-3.5 w-3.5 mr-1.5" />
                    )}
                    <span>{isSubmittingEdits ? 'Submitting…' : 'Submit Edits'}</span>
                  </Button>
                )}
                {canResumeFromHold && (
                  <Button
                    variant="default"
                    size="sm"
                    className="h-8 text-xs px-3 bg-green-50 hover:bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:hover:bg-green-900 dark:text-green-300 dark:border-green-800"
                    onClick={handleResumeFromHold}
                  >
                    <PlayCircle className="h-3.5 w-3.5 mr-1.5" />
                    <span>Resume from hold</span>
                  </Button>
                )}
                {canSendToEditing && (
                  <Button
                    variant="default"
                    size="sm"
                    className="h-8 text-xs px-3 bg-purple-50 hover:bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-950 dark:hover:bg-purple-900 dark:text-purple-300 dark:border-purple-800"
                    onClick={handleSendToEditing}
                    disabled={isSendingToEditing}
                  >
                    {isSendingToEditing ? (
                      <Loader2 aria-hidden="true" className="h-3.5 w-3.5 mr-1.5" />
                    ) : (
                      <Send className="h-3.5 w-3.5 mr-1.5" />
                    )}
                    <span>{isSendingToEditing ? 'Sending...' : 'Send to Editing'}</span>
                  </Button>
                )}
                {canApproveEditingReview && handleApproveEditingReview && (
                  <Button
                    variant="default"
                    size="sm"
                    className="h-8 text-xs px-3 bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:hover:bg-amber-900 dark:text-amber-300 dark:border-amber-800"
                    onClick={handleApproveEditingReview}
                    disabled={isApprovingEditingReview}
                  >
                    {isApprovingEditingReview ? (
                      <Loader2 aria-hidden="true" className="h-3.5 w-3.5 mr-1.5" />
                    ) : (
                      <CheckCircle className="h-3.5 w-3.5 mr-1.5" />
                    )}
                    <span>{isApprovingEditingReview ? 'Approving...' : 'Approve Edits'}</span>
                  </Button>
                )}
                {canFinalise && (
                  <Button
                    variant="default"
                    size="sm"
                    className="h-8 text-xs px-3 bg-green-50 hover:bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:hover:bg-green-900 dark:text-green-300 dark:border-green-800"
                    onClick={handleFinalise}
                    disabled={isFinalising}
                  >
                    {isFinalising ? (
                      <Loader2 aria-hidden="true" className="h-3.5 w-3.5 mr-1.5" />
                    ) : (
                      <CheckCircle className="h-3.5 w-3.5 mr-1.5" />
                    )}
                    <span>{isFinalising ? 'Finalizing...' : 'Finalize'}</span>
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {showMobileFooter && (
        <div className="shoot-details-overview-footer fixed shootDesktop:hidden bottom-0 left-0 right-0 bg-background border-t shadow-lg z-50 px-3 py-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)]">
          <div className="flex gap-2 w-full overflow-x-auto">
            {showMobileEditActions && (
              <>
                <Button
                  variant="default"
                  size="sm"
                  className="flex-1 h-10 text-sm px-3 whitespace-nowrap"
                  onClick={() => editActions?.save()}
                  disabled={!editActions || isSavingChanges}
                >
                  {isSavingChanges ? (
                    <>
                      <Loader2 aria-hidden="true" className="h-4 w-4 mr-1.5" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4 mr-1.5" />
                      Save Changes
                    </>
                  )}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-10 px-4 text-sm whitespace-nowrap"
                  onClick={() => editActions?.cancel()}
                  disabled={!editActions || isSavingChanges}
                >
                  Cancel
                </Button>
              </>
            )}
            {activeTab === 'media' && activeMediaDisplayTab === 'uploaded' && canSubmitRaw && handleSubmitRaw && (
              <Button
                variant="default"
                size="sm"
                className="flex-1 h-9 text-xs px-3 bg-emerald-600 hover:bg-emerald-700 text-white whitespace-nowrap"
                onClick={handleSubmitRaw}
                disabled={isSubmittingRaw || hasInflightUploads}
              >
                {isSubmittingRaw ? (
                  <Loader2 aria-hidden="true" className="h-3.5 w-3.5 mr-1.5" />
                ) : (
                  <UploadIcon className="h-3.5 w-3.5 mr-1.5" />
                )}
                <span>{isSubmittingRaw ? 'Submitting…' : 'Submit Raw Files'}</span>
              </Button>
            )}
            {activeTab === 'media' && activeMediaDisplayTab === 'edited' && canSubmitEdits && handleSubmitEdits && (
              <Button
                variant="default"
                size="sm"
                className="flex-1 h-9 text-xs px-3 bg-emerald-600 hover:bg-emerald-700 text-white whitespace-nowrap"
                onClick={handleSubmitEdits}
                disabled={isSubmittingEdits || hasInflightUploads}
              >
                {isSubmittingEdits ? (
                  <Loader2 aria-hidden="true" className="h-3.5 w-3.5 mr-1.5" />
                ) : (
                  <CheckSquare className="h-3.5 w-3.5 mr-1.5" />
                )}
                <span>{isSubmittingEdits ? 'Submitting…' : 'Submit Edits'}</span>
              </Button>
            )}
          </div>
        </div>
      )}
    </ShootUnitScopeProvider>
  );
}
