import { HoldRequestsPanel } from './HoldRequestsPanel';
import { AryeoRequestsPanel } from './AryeoRequestsPanel';
import type { AryeoRequestsState } from '@/features/dashboard/hooks/useAryeoRequests';
import { RescheduleRequestsPanel } from './RescheduleRequestsPanel';
import { OverdueClientsPanel } from './OverdueClientsPanel';
import type { OverdueClientsState } from '@/features/dashboard/hooks/useOverdueClients';
import type { HoldRequestsState } from '@/features/dashboard/hooks/useHoldRequests';
import type { RescheduleRequestsState } from '@/features/dashboard/hooks/useRescheduleRequests';
import { EmptyState } from '@/components/ui/empty-state';
import React, { useEffect, useRef, useState } from 'react';
import { DashboardIssueItem, DashboardShootSummary, DashboardClientRequest, DashboardCancellationItem } from '@/types/dashboard';
import { Card } from './SharedComponents';
import { cn } from '@/lib/utils';
import { useRequestManager } from '@/context/RequestManagerContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EditingRequest } from '@/services/editingRequestService';
import { EditingRequestsContent } from '@/components/requests/EditingRequestsContent';
import { useStudioRevisionRequests } from '@/context/studioRevisionRequestsState';
import { MapPin, User, ChevronLeft, ChevronRight } from 'lucide-react';
import { CancellationDecisionActions } from '@/components/dashboard/CancellationDecisionActions';
import { InlineSpinner as Loader2 } from '@/components/ui/inline-spinner';
import { API_BASE_URL } from '@/config/env';
import { useToast } from '@/hooks/use-toast';
import { DASHBOARD_MOBILE_PANEL_CLASS } from '@/features/dashboard/utils/dashboardMobilePanel';

type RequestsTab = 'client' | 'editing' | 'cancellation' | 'hold' | 'reschedule' | 'overdue' | 'aryeo';

export type CancellationShootItem = DashboardCancellationItem;

interface PendingReviewsCardProps {
  aryeoRequests?: AryeoRequestsState;
  canManageAryeo?: boolean;
  managerMode?: boolean;
  initialCategory?: RequestsTab;
  overdueClients?: OverdueClientsState;
  holdRequests?: HoldRequestsState;
  rescheduleRequests?: RescheduleRequestsState;
  reviews: DashboardShootSummary[];
  issues: DashboardIssueItem[];
  onSelect: (shoot: DashboardShootSummary) => void;
  title?: string;
  emptyRequestsText?: string;
  // Client requests click handler - opens shoot modal with Requests tab
  onClientIssueClick?: (issue: DashboardIssueItem) => void;
  // Special Editing Requests props
  editingRequests?: EditingRequest[];
  editingRequestsLoading?: boolean;
  onCreateEditingRequest?: () => void;
  onEditingRequestClick?: (requestId: number) => void;
  editingActionLabel?: string;
  // Client Requests props
  clientRequests?: DashboardClientRequest[];
  clientRequestsLoading?: boolean;
  onClientRequestClick?: (request: DashboardClientRequest) => void;
  // Show tabs
  showEditingTab?: boolean;
  showClientTab?: boolean;
  // Cancellation requests props
  cancellationShoots?: DashboardCancellationItem[];
  showCancellationTab?: boolean;
  onApproveCancellation?: (shootId: number, decision?: 'charge_fee' | 'waive_fee') => Promise<void>;
  onRejectCancellation?: (shootId: number) => Promise<void>;
}

const severityBadge = (severity: DashboardIssueItem['severity']) => {
  switch (severity) {
    case 'high':
      return 'bg-destructive text-destructive-foreground border-destructive/30';
    case 'medium':
      return 'bg-amber-500 text-white border-amber-500/30 dark:bg-amber-600 dark:text-amber-50';
    default:
      return 'bg-slate-500 text-white border-slate-500/30 dark:bg-slate-600 dark:text-slate-50';
  }
};

const severityFromStatus = (status?: string | null): DashboardIssueItem['severity'] => {
  const normalized = (status || '').toLowerCase();
  if (normalized === 'resolved' || normalized === 'completed') return 'low';
  if (normalized === 'in-progress' || normalized === 'in_progress') return 'medium';
  return 'high';
};

const isActiveClientRequest = (status?: string | null) => {
  const normalized = (status || '').toLowerCase();
  return normalized !== 'dismissed';
};

const isResolvedClientRequest = (status?: string | null) => {
  const normalized = (status || '').toLowerCase();
  return normalized === 'resolved' || normalized === 'completed';
};

const isWithinResolvedGracePeriod = (request: DashboardClientRequest) => {
  if (!isResolvedClientRequest(request.status)) {
    return true;
  }

  const referenceTime = request.updatedAt || request.createdAt;
  if (!referenceTime) {
    return true;
  }

  const timestamp = new Date(referenceTime).getTime();
  if (!Number.isFinite(timestamp)) {
    return true;
  }

  return Date.now() - timestamp < 24 * 60 * 60 * 1000;
};

export const PendingReviewsCard: React.FC<PendingReviewsCardProps> = React.memo((props) => {
 const {
  aryeoRequests,
  canManageAryeo = false,
  managerMode = false,
  initialCategory = 'client',
  overdueClients,
  holdRequests,
  rescheduleRequests,
  reviews,
  issues,
  onSelect,
  title = 'Requests',
  emptyRequestsText = 'No active requests.',
  onClientIssueClick,
  editingRequests = [],
  editingRequestsLoading = false,
  onCreateEditingRequest,
  onEditingRequestClick,
  editingActionLabel = 'New request',
  clientRequests = [],
  clientRequestsLoading = false,
  onClientRequestClick,
  showEditingTab = false,
  showClientTab = false,
  cancellationShoots = [],
  showCancellationTab = false,
  onApproveCancellation,
  onRejectCancellation,
 } = props;
  const { openModal, closeModal, registerCategories } = useRequestManager();
  const studio = useStudioRevisionRequests();
  const { toast } = useToast();
  const [resolvedIssues, setResolvedIssues] = useState<Set<number>>(new Set());
  const [dismissedClientRequestIds, setDismissedClientRequestIds] = useState<Set<string>>(new Set());
  const [dismissingClientRequestId, setDismissingClientRequestId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<RequestsTab>(initialCategory);
  const [drillIn, setDrillIn] = useState(false);
  const [cancellationActionLoading, setCancellationActionLoading] = useState<string | null>(null);

  const safeIssues = Array.isArray(issues) ? issues : [];
  const visibleIssues = safeIssues.filter(issue => issue && !resolvedIssues.has(issue.id));
  const safeClientRequests = Array.isArray(clientRequests) ? clientRequests : [];
  const activeClientRequests = safeClientRequests.filter((request) => (
    isActiveClientRequest(request.status) &&
    isWithinResolvedGracePeriod(request) &&
    !dismissedClientRequestIds.has(String(request.id))
  ));
  const displayClientRequests = showClientTab;

  const handleDismissClientRequest = async (request: DashboardClientRequest) => {
    if (request.canUpdate === false) return;
    const shootId = request.shootId || request.shoot?.id;
    if (!shootId) {
      toast({
        title: 'Shoot unavailable',
        description: 'This request is no longer linked to an active shoot.',
        variant: 'destructive',
      });
      return;
    }

    const requestId = String(request.id);
    setDismissingClientRequestId(requestId);
    try {
      const token = localStorage.getItem('authToken') || localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/api/shoots/${shootId}/issues/${requestId}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ status: 'dismissed' }),
      });

      if (!response.ok) {
        throw new Error('Failed to dismiss request');
      }

      setDismissedClientRequestIds((prev) => new Set(prev).add(requestId));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('shoot-request-updated'));
      }
      toast({
        title: 'Request dismissed',
        description: 'The resolved request has been closed.',
      });
    } catch (error) {
      toast({
        title: 'Unable to dismiss request',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setDismissingClientRequestId(null);
    }
  };

  const activeEditingRequests = Array.isArray(editingRequests) 
    ? editingRequests.filter(r => r && r.status !== 'completed') 
    : [];

  const tabs: { id: RequestsTab; label: string; count: number }[] = [
    {
      id: 'client',
      label: displayClientRequests ? 'Client' : 'Issues',
      count: displayClientRequests ? activeClientRequests.length : visibleIssues.length,
    },
  ];
  
  if (showEditingTab || studio.enabled) {
    tabs.push({ id: 'editing', label: 'Editing', count: activeEditingRequests.length + studio.activeCount });
  }

  const safeCancellationShoots = Array.isArray(cancellationShoots) ? cancellationShoots : [];
  if (showCancellationTab) {
    tabs.push({ id: 'cancellation', label: 'Cancellation', count: safeCancellationShoots.length });
  }

  if (holdRequests) {
    tabs.push({ id: 'hold', label: 'Hold', count: holdRequests.shoots.length });
  }

  if (rescheduleRequests) {
    tabs.push({
      id: 'reschedule',
      label: 'Reschedule',
      // Badge/tab count is pending-only so rejected/approved history does not inflate Indicators.
      count: rescheduleRequests.pendingCount,
    });
  }

  if (overdueClients) {
    tabs.push({ id: 'overdue', label: 'Overdue', count: overdueClients.total });
  }
  if (aryeoRequests) {
    tabs.push({ id: 'aryeo', label: 'Aryeo', count: aryeoRequests.pendingCount });
  }

  const contentRef = useRef<(category: RequestsTab) => React.ReactNode>(() => null);
  contentRef.current = (category) => <PendingReviewsCard {...props} managerMode initialCategory={category} />;
  const clientRequestsRef = useRef(clientRequests);
  clientRequestsRef.current = clientRequests;
  const categorySignature = tabs.map(({ id, label, count }) => `${id}:${label}:${count}`).join('|');
  const contentSignature = JSON.stringify([aryeoRequests, clientRequests, editingRequests, editingRequestsLoading, clientRequestsLoading, cancellationShoots, issues, holdRequests?.shoots, holdRequests?.loading, holdRequests?.error, holdRequests?.actioning, rescheduleRequests?.requests, rescheduleRequests?.loading, rescheduleRequests?.error, rescheduleRequests?.actioning, overdueClients?.clients, overdueClients?.page, overdueClients?.loading, overdueClients?.error, overdueClients?.reminding, overdueClients?.reminderFeedback]);
  useEffect(() => {
    if (managerMode || !registerCategories) return;
    const categories = categorySignature.split('|').map((entry) => {
      const [id, label, count] = entry.split(':');
      return { id: id as RequestsTab, label, count: Number(count), renderContent: () => contentRef.current(id as RequestsTab) };
    });
    registerCategories(categories, clientRequestsRef.current);
    return () => registerCategories([]);
  }, [categorySignature, contentSignature, managerMode, registerCategories]);
  // All breakpoints: category list with counts → chevron drill-in → back
  // (single-tab roles skip the list and show content directly).
  const showTypeList = !managerMode && tabs.length > 1 && !drillIn;
  const showContent = managerMode || drillIn || tabs.length <= 1;
  const activeTabMeta = tabs.find((tab) => tab.id === activeTab) ?? tabs[0];

  const selectType = (id: RequestsTab) => {
    setActiveTab(id);
    setDrillIn(true);
  };

  const tabAriaLabel = (tab: { label: string; count: number }) => (
    tab.count > 0 ? `${tab.label} (${tab.count})` : tab.label
  );

  // Type-list mode packs to content (footer under last row); drill-in keeps h-[420px].
  return (
    <Card
      className={cn(
        !managerMode && DASHBOARD_MOBILE_PANEL_CLASS,
        'flex min-h-0 min-w-0 flex-col overflow-hidden',
        managerMode
          ? 'h-full flex-1 rounded-none border-0 bg-transparent p-0 shadow-none sm:p-0'
          : cn('shrink-0 sm:flex-none', showTypeList ? 'h-auto' : 'h-[420px]'),
      )}
    >
      <div
        className={cn('flex flex-col min-h-0', showTypeList ? 'flex-none' : 'h-full flex-1')}
        data-testid="pending-reviews-card"
        data-requests-layout={showTypeList ? 'type-list' : 'content'}
      >
        {!managerMode && <div className="mb-2 hidden flex-shrink-0 items-center justify-between sm:flex">
          <h2 className="text-base font-bold text-foreground sm:text-lg">{title}</h2>
        </div>}

        {/* Category list with counts + chevron drill-in (all breakpoints) */}
        {showTypeList && (
          <div className="flex-none" data-testid="request-type-list">
            <div className="space-y-1.5 md:space-y-2" style={{ WebkitOverflowScrolling: 'touch' }}>
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => selectType(tab.id)}
                  aria-label={tabAriaLabel(tab)}
                  className="w-full flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/20 px-3 py-2 text-left hover:border-primary/40 hover:bg-muted/30 transition-colors"
                >
                  <span className="text-sm font-medium text-foreground">{tab.label}</span>
                  <span className="flex items-center gap-1.5 flex-shrink-0">
                    <Badge
                      variant={tab.count > 0 ? 'destructive' : 'secondary'}
                      className="text-[10px] font-semibold tabular-nums px-1.5 py-0"
                      data-testid={`request-tab-count-${tab.id}`}
                    >
                      {tab.count}
                    </Badge>
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Drill-in header */}
        {!managerMode && drillIn && tabs.length > 1 && (
          <div className="mb-2 flex flex-shrink-0 items-center gap-1 border-b border-border pb-2">
            <button
              type="button"
              onClick={() => setDrillIn(false)}
              className="inline-flex items-center gap-0.5 rounded-md px-1 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label="Back to Requests"
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              <span>Requests</span>
            </button>
            {activeTabMeta && (
              <span className="ml-1 truncate text-xs font-semibold text-foreground">
                {activeTabMeta.label}
                {activeTabMeta.count > 0 ? ` (${activeTabMeta.count})` : ''}
              </span>
            )}
          </div>
        )}

        {showContent && (
          <>
            {activeTab === 'aryeo' && aryeoRequests && <AryeoRequestsPanel requests={aryeoRequests} canManage={canManageAryeo} />}
            {activeTab === 'overdue' && overdueClients && <OverdueClientsPanel overdue={overdueClients} />}

            {activeTab === 'hold' && holdRequests && <HoldRequestsPanel requests={holdRequests} />}

            {activeTab === 'reschedule' && rescheduleRequests && (
              <RescheduleRequestsPanel requests={rescheduleRequests} />
            )}

            {/* Client Tab Content */}
            {activeTab === 'client' && (
              <div className="flex-1 flex flex-col min-h-0">
                {displayClientRequests ? (
                  activeClientRequests.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center text-center text-sm text-muted-foreground sm:pb-3">
                      {clientRequestsLoading ? 'Loading requests...' : <EmptyState icon="requests" title={emptyRequestsText} size="compact" />}
                    </div>
                  ) : (
                    <div className="flex-1 min-h-0 overflow-y-auto sm:pb-0" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
                      <div className="space-y-1.5" style={{ WebkitOverflowScrolling: 'touch' }}>
                        {activeClientRequests.slice(0, managerMode ? undefined : 7).map((request) => {
                          const isResolved = isResolvedClientRequest(request.status);
                          const requestId = String(request.id);

                          return (
                          <button
                            key={request.id}
                            onClick={() => openModal(safeClientRequests, String(request.id))}
                            className="w-full text-left rounded-lg border border-border/60 bg-muted/20 p-2.5 hover:border-primary/40 hover:bg-muted/30 transition-colors"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-medium text-foreground break-words flex-1 min-w-0 line-clamp-1">
                                {request.note}
                              </p>
                              <div className="flex items-center gap-1 flex-shrink-0">
                                <Badge className={cn('text-[9px] font-semibold border whitespace-nowrap px-1.5 py-0', severityBadge(severityFromStatus(request.status)))}>
                                  {request.status}
                                </Badge>
                                {isResolved && request.canUpdate !== false && (
                                  <span
                                    role="button"
                                    tabIndex={0}
                                    className="inline-flex h-6 items-center rounded-md border border-border/70 px-2 text-[10px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                                    onClick={(event) => {
                                      event.preventDefault();
                                      event.stopPropagation();
                                      void handleDismissClientRequest(request);
                                    }}
                                    onKeyDown={(event) => {
                                      if (event.key !== 'Enter' && event.key !== ' ') {
                                        return;
                                      }
                                      event.preventDefault();
                                      event.stopPropagation();
                                      void handleDismissClientRequest(request);
                                    }}
                                  >
                                    {dismissingClientRequestId === requestId ? (
                                      <Loader2 aria-hidden="true" className="h-3 w-3" />
                                    ) : (
                                      'Dismiss'
                                    )}
                                  </span>
                                )}
                              </div>
                            </div>
                            {request.shoot?.client?.name && (
                              <p className="text-[10px] text-muted-foreground mt-0.5 truncate">
                                {request.shoot.client.name}
                              </p>
                            )}
                          </button>
                          );
                        })}
                      </div>
                    </div>
                  )
                ) : visibleIssues.length === 0 ? (
                  <EmptyState icon="clear" title={emptyRequestsText} size="compact" className="flex-1" />
                ) : (
                  <div className="flex-1 min-h-0 overflow-y-auto sm:pb-0" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
                    <div className="space-y-1.5" style={{ WebkitOverflowScrolling: 'touch' }}>
                      {visibleIssues.slice(0, managerMode ? undefined : 7).map((issue) => (
                        <button
                          key={issue.id}
                          onClick={() => { if (managerMode) closeModal(); onClientIssueClick?.(issue); }}
                          className="w-full text-left rounded-lg border border-border/60 bg-muted/20 p-2.5 hover:border-primary/40 hover:bg-muted/30 transition-colors"
                          disabled={!onClientIssueClick}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium text-foreground break-words flex-1 min-w-0 line-clamp-1">
                              {issue.message}
                            </p>
                            <div className="flex items-center gap-1 flex-shrink-0">
                              <Badge className={cn('text-[9px] font-semibold border whitespace-nowrap px-1.5 py-0', severityBadge(issue.severity))}>
                                {issue.severity}
                              </Badge>
                            </div>
                          </div>
                          {issue.client && (
                            <p className="text-[10px] text-muted-foreground mt-0.5 truncate">
                              {issue.client}
                            </p>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Special Editing Requests Tab Content */}
            {activeTab === 'editing' && (showEditingTab || studio.enabled) && (
              <EditingRequestsContent managerMode={managerMode} editingRequests={editingRequests} editingRequestsLoading={editingRequestsLoading} onCreateEditingRequest={onCreateEditingRequest} onEditingRequestClick={onEditingRequestClick} editingActionLabel={editingActionLabel} showShootRequests={showEditingTab} />
            )}

            {/* Cancellation Tab Content */}
            {activeTab === 'cancellation' && showCancellationTab && (
              <div className="flex-1 flex flex-col min-h-0">
                {safeCancellationShoots.length === 0 ? (
                  <EmptyState icon="clear" title={<>No pending cancellations.</>} size="compact" />
                ) : (
                  <div className="flex-1 min-h-0 overflow-y-auto sm:pb-0" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
                    <div className="space-y-1.5" style={{ WebkitOverflowScrolling: 'touch' }}>
                      {safeCancellationShoots.slice(0, managerMode ? undefined : 7).map((shoot) => {
                        const chargeActionKey = `${shoot.id}:charge_fee`;
                        const waiveActionKey = `${shoot.id}:waive_fee`;
                        const rejectActionKey = `${shoot.id}:reject`;
                        const isActioning = cancellationActionLoading?.startsWith(`${shoot.id}:`) ?? false;
                        return (
                          <div
                            key={shoot.id}
                            className="rounded-lg border border-border/60 bg-muted/20 p-2.5 space-y-1.5"
                          >
                            <div className="flex items-start gap-2">
                              <MapPin className="h-3 w-3 text-muted-foreground mt-0.5 flex-shrink-0" strokeWidth={1.5} />
                              <span className="text-xs font-medium text-foreground leading-tight line-clamp-1">
                                {shoot.address || `Shoot #${shoot.id}`}
                              </span>
                            </div>
                            {shoot.clientName && (
                              <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                                <User className="h-2.5 w-2.5" strokeWidth={1.5} />
                                {shoot.clientName}
                              </div>
                            )}
                            {shoot.cancellationReason && (
                              <p className="text-[10px] text-muted-foreground italic border-l-2 border-rose-300 dark:border-rose-700 pl-2 line-clamp-2">
                                {shoot.cancellationReason}
                              </p>
                            )}
                            <CancellationDecisionActions
                              shootId={shoot.id}
                              addressLabel={shoot.address || `Shoot #${shoot.id}`}
                              actionLoading={cancellationActionLoading}
                              disabled={isActioning}
                              density="compact"
                              onCharge={async () => {
                                if (!onApproveCancellation) return;
                                setCancellationActionLoading(chargeActionKey);
                                try { await onApproveCancellation(shoot.id, 'charge_fee'); } finally { setCancellationActionLoading(null); }
                              }}
                              onWaive={async () => {
                                if (!onApproveCancellation) return;
                                setCancellationActionLoading(waiveActionKey);
                                try { await onApproveCancellation(shoot.id, 'waive_fee'); } finally { setCancellationActionLoading(null); }
                              }}
                              onReject={async () => {
                                if (!onRejectCancellation) return;
                                setCancellationActionLoading(rejectActionKey);
                                try { await onRejectCancellation(shoot.id); } finally { setCancellationActionLoading(null); }
                              }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {!managerMode && <div className={cn(showTypeList ? 'mt-1.5' : 'mt-3', 'shrink-0 border-t border-border/60 pt-2')}>
          <Button size="sm" variant="ghost" className="h-8 w-full justify-between px-2 text-xs text-primary" onClick={() => openModal(safeClientRequests, null, showTypeList ? 'client' : activeTab)}>
            <span>{showTypeList ? 'View all requests' : `View all ${activeTabMeta?.label.toLowerCase() ?? 'requests'}`}</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>}
      </div>
    </Card>
  );
});
