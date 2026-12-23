import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CreditCard } from "lucide-react";
import { format } from "date-fns";

import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { useAuth } from "@/components/auth/AuthProvider";
import { requiresFirstUseAgreement } from "@/components/auth/firstUseAgreement";
import { useIsMobile } from "@/hooks/use-mobile";
import { ClientCheckin } from "@/features/checkins/Checkin";
import { listingStudioClient } from "@/services/listingStudioClientService";
import { PageHeader } from "@/components/layout/PageHeader";
import { RescheduleDialog } from "@/components/dashboard/RescheduleDialog";
import { StripePaymentDialog } from "@/components/payments/StripePaymentDialog";
import { ClientInvoiceDialog } from "@/components/invoices/ClientInvoiceDialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ClientEmailHealthNotice } from "@/components/email/ClientEmailHealthNotice";
import { DashboardNoticeStack } from "@/components/dashboard/DashboardNoticeStack";
import { RoleMetricTilesCard } from "@/components/dashboard/v2/RoleMetricTilesCard";
import type { DashboardClientRequest, DashboardShootSummary } from "@/types/dashboard";
import type { UserData } from "@/types/auth";
import type { ShootData } from "@/types/shoots";
import type { useToast } from "@/hooks/use-toast";
import { normalizeEmailHealth } from "@/utils/emailHealth";
import {
  CLIENT_VISIBLE_DELIVERED_STATUS_KEYWORDS,
  type ClientShootRecord,
} from "@/utils/dashboardDerivedUtils";
import { API_BASE_URL } from "@/config/env";
import { usePermission } from "@/hooks/usePermission";
import { useStudioRevisionRequests } from '@/context/studioRevisionRequestsState';
import { useClientBilling } from "@/hooks/useClientBilling";
import { emptyClientBillingSummary, toClientBillingInvoiceViewData } from "@/services/clientBillingService";
import type { ClientBillingItem } from "@/types/clientBilling";
import { toInvoiceViewDialogInvoice } from "@/pages/accountingPageUtils";
import { getShootServiceItems } from "@/utils/shootServiceItems";
import { getShootLocalDate, parseLocalYmd } from "@/utils/shootLocalDate";
import { formatTimeForDisplay } from "@/utils/availabilityUtils";
import { cn } from "@/lib/utils";
import { resolveClientCancelEndpoint } from "../utils/clientCancelRequest";

import { DashboardOnboarding } from "../components/DashboardOnboarding";
import { dashboardOnboardingConfig } from "../config/dashboardOnboardingConfig";
import { ClientInvoicesCard } from "../components/ClientInvoicesCard";
import { ClientBookingPrompt } from "../components/ClientBookingPrompt";
import { ClientMyShoots } from "../components/ClientMyShoots";
import { DashboardMobileToolbarContext } from '../components/dashboardMobileToolbarContext';
import { ClientAccessInfoDialog } from "../components/ClientAccessInfoDialog";
import { ClientDeliveryBanner } from "../components/ClientDeliveryBanner";
import { ProfileCompletionNotice } from "../components/ProfileCompletionNotice";
import { DASHBOARD_DESCRIPTION } from "../constants";
import {
  DASHBOARD_MOBILE_PAGE_CLASS,
  DASHBOARD_MOBILE_SECTION_PANEL_INNER_CLASS,
  DASHBOARD_MOBILE_SECTION_TABS_CLASS,
  DASHBOARD_MOBILE_SECTION_TABS_STICKY_CLASS,
  DASHBOARD_MOBILE_TAB_LIST_CLASS,
  DASHBOARD_MOBILE_TAB_ROW_CLASS,
  DASHBOARD_MOBILE_TAB_TRIGGER_CLASS,
} from "../utils/dashboardMobilePanel";
import { useDashboardOnboarding } from "../hooks/useDashboardOnboarding";
import { hasPendingVisit, useClientShootTabs } from "../hooks/useClientShootTabs";
import { useClientDashboardMetrics } from "../hooks/useDashboardMetrics";
import { useClientDeliveryNotifications } from "../hooks/useClientDeliveryNotifications";
import type { MobileClientDashboardTab } from "../types";

type ToastFn = ReturnType<typeof useToast>["toast"];

async function studioDue(signal: AbortSignal) {
  return Boolean(await listingStudioClient.earlyOffer(signal));
}

const LazyInvoiceViewDialog = React.lazy(() =>
  import('@/components/invoices/InvoiceViewDialog').then((module) => ({ default: module.InvoiceViewDialog })),
);

interface ClientDashboardViewProps {
  shootsReady: boolean;
  shootDetailsOpen: boolean;
  clientRequests: DashboardClientRequest[];
  clientRequestsLoading: boolean;
  clientCompletedRecords: ClientShootRecord[];
  clientDesktopLeftColumnRef: React.RefObject<HTMLDivElement | null>;
  clientDesktopShootsContainerRef: React.RefObject<HTMLDivElement | null>;
  clientDesktopShootsHeight: number | null;
  clientEmailActionPending: boolean;
  clientEmailResendFeedback?: { ok: boolean; message: string } | null;
  clientOnHoldRecords: ClientShootRecord[];
  clientShoots: ShootData[];
  clientUpcomingRecords: ClientShootRecord[];
  greetingTitle: React.ReactNode;
  isMobile: boolean;
  mobileClientTab: MobileClientDashboardTab;
  refresh: () => void | Promise<void>;
  shootDetailsModal: React.ReactNode;
  toast: ToastFn;
  user: UserData | null;
  onManageClientEmail: () => void;
  onOpenSupportEmail: (subject: string, body?: string) => void;
  onResendClientVerification: () => void | Promise<void>;
  onOpenClientRequests: () => void;
  onOpenDeliveredShoot: (shootId: number) => void | Promise<void>;
  onSetMobileClientTab: (tab: MobileClientDashboardTab) => void;
  onSetOpenDownloadOnSelect: (open: boolean) => void;
  onSetSelectedShoot: (shoot: DashboardShootSummary | null) => void;
}

export const ClientDashboardView = ({
  shootsReady,
  shootDetailsOpen,
  clientRequests,
  clientRequestsLoading,
  clientCompletedRecords,
  clientDesktopLeftColumnRef,
  clientDesktopShootsContainerRef,
  clientDesktopShootsHeight,
  clientEmailActionPending,
  clientEmailResendFeedback,
  clientOnHoldRecords,
  clientShoots,
  clientUpcomingRecords,
  greetingTitle,
  isMobile,
  mobileClientTab,
  refresh,
  shootDetailsModal,
  toast,
  user,
  onManageClientEmail,
  onOpenSupportEmail,
  onResendClientVerification,
  onOpenClientRequests,
  onOpenDeliveredShoot,
  onSetMobileClientTab,
  onSetOpenDownloadOnSelect,
  onSetSelectedShoot,
}: ClientDashboardViewProps) => {
  const navigate = useNavigate();
  const { can, isLoading: permissionsLoading } = usePermission();
  const { isImpersonating } = useAuth();
  const [downloadFor, setDownloadFor] = useState<string | null>(null);
  // Details and payment dialogs unmount the check-in, so defer at the visit level.
  useEffect(() => {
    const defer = () => setDownloadFor(String(user?.id));
    window.addEventListener("shoot-media-download-started", defer);
    return () => window.removeEventListener("shoot-media-download-started", defer);
  }, [user?.id]);
  const awaitingTerms = !isImpersonating && requiresFirstUseAgreement(user?.metadata);
  const promptsAllowed = !isImpersonating && !awaitingTerms && downloadFor !== String(user?.id);
  const studioRevisions = useStudioRevisionRequests();
  const canViewClientBillingWidget = can("dashboard-client-billing", "view");
  const { data: clientBillingData, loading: clientBillingLoading } = useClientBilling();
  const [selectedClientInvoice, setSelectedClientInvoice] = useState<ClientBillingItem | null>(null);
  const clientBillingSummary = canViewClientBillingWidget
    ? clientBillingData?.summary ?? emptyClientBillingSummary
    : emptyClientBillingSummary;
  const clientMetricTiles = useClientDashboardMetrics({
    clientBillingSummary,
    clientCompletedRecords,
    clientOnHoldRecords,
    clientShoots,
    navigate,
  });
  const [rescheduleDialogOpen, setRescheduleDialogOpen] = useState(false);
  const [shootToReschedule, setShootToReschedule] = useState<ShootData | null>(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [shootToPay, setShootToPay] = useState<ClientShootRecord | null>(null);
  const [stripePaymentOpen, setStripePaymentOpen] = useState(false);
  const [paymentSelectionOpen, setPaymentSelectionOpen] = useState(false);
  const [selectedShootsForPayment, setSelectedShootsForPayment] = useState<ClientShootRecord[]>([]);
  const [multiPaymentOpen, setMultiPaymentOpen] = useState(false);
  const [accessInfoOpen, setAccessInfoOpen] = useState(false);
  const [accessInfoRecord, setAccessInfoRecord] = useState<ClientShootRecord | null>(null);
  const { clientShootsTab, setClientShootsTab, showDelivered } = useClientShootTabs(
    shootsReady,
    clientUpcomingRecords.length,
    clientCompletedRecords.length,
  );
  const [mobileToolbarHost, setMobileToolbarHost] = useState<HTMLDivElement | null>(null);
  const deliveryNotifications = useClientDeliveryNotifications();
  const clientOnboarding = useDashboardOnboarding(user, "client");
  const phone = useIsMobile();
  const [finishedStack, setFinishedStack] = useState<string | null>(null);
  const bookingEligible = promptsAllowed && showDelivered && can("book-shoot", "create") &&
    !clientCompletedRecords.some(({ data }) => hasPendingVisit(data));
  const promptsPaused = clientOnboarding.welcomeOpen || clientOnboarding.tourOpen || shootDetailsOpen ||
    rescheduleDialogOpen || paymentModalOpen || stripePaymentOpen || paymentSelectionOpen ||
    multiPaymentOpen || accessInfoOpen || !!selectedClientInvoice;
  const openBooking = () => navigate("/book-shoot");
  const shootToPayServiceItems = shootToPay
    ? getShootServiceItems(shootToPay.data).filter((item) => item.balanceDue > 0.01)
    : [];
  const shootToPayBalanceDue =
    (shootToPay?.data.payment?.totalQuote ?? 0) - (shootToPay?.data.payment?.totalPaid ?? 0);
  const activeClientRequestCount = clientRequests.filter((request) =>
    request.status === "open" || request.status === "in-progress" || request.status === "in_progress",
  ).length;

  // Sidebar replay-button visibility and replay-request handling are owned by
  // the generalized useDashboardOnboarding hook (shared across all roles), so
  // the client view no longer emits/listens via the legacy client event bus.

  useEffect(() => {
    if (mobileClientTab === "requests") {
      onSetMobileClientTab("shoots");
    }
  }, [mobileClientTab, onSetMobileClientTab]);

  const handleReschedule = (record: ClientShootRecord) => {
    setShootToReschedule(record.data);
    setRescheduleDialogOpen(true);
  };
  const handleCancelShoot = async (record: ClientShootRecord) => {
    try {
      const token = localStorage.getItem("authToken") || localStorage.getItem("token");
      const normalizedStatus = (record.summary.workflowStatus || record.summary.status || "").toLowerCase();
      // Match shoot-details modal: unapproved bookings withdraw immediately;
      // already-scheduled (and similar) shoots submit a cancellation *request*
      // so staff can approve it. The tile always labels this "Request to cancel".
      const endpoint = resolveClientCancelEndpoint(normalizedStatus);
      if (!endpoint) {
        toast({
          title: "Cancellation unavailable",
          description: "This shoot cannot be cancelled from the client dashboard.",
          variant: "destructive",
        });
        return;
      }
      const isRequestedShoot = endpoint === "withdraw-request";
      const response = await fetch(`${API_BASE_URL}/api/shoots/${record.data.id}/${endpoint}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          reason: isRequestedShoot
            ? "Client withdrew requested shoot"
            : "Client requested cancellation",
          ...(isRequestedShoot ? {} : { cancellation_fee_notice_acknowledged: true }),
        }),
      });

      if (response.ok) {
        toast({
          title: isRequestedShoot ? "Shoot cancelled" : "Cancellation request submitted",
          description: isRequestedShoot
            ? `Your requested shoot for ${record.summary.addressLine} has been cancelled.`
            : `Your cancellation request for ${record.summary.addressLine} is pending approval.`,
        });
        refresh();
      } else {
        const error = await response.json().catch(() => ({}));
        toast({
          title: "Error",
          description: error.message || "Failed to request cancellation",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to request cancellation. Please try again.",
        variant: "destructive",
      });
    }
  };
  const handleContactSupport = () => onOpenSupportEmail("Client dashboard support");
  const handleDownloadShoot = (record: ClientShootRecord) => {
    onSetOpenDownloadOnSelect(true);
    onSetSelectedShoot(record.summary);
  };
  const handleRebookShoot = (record: ClientShootRecord) =>
    navigate(`/book-shoot?template=${record.data.id}`);
  const handleRequestRevision = (record: ClientShootRecord) =>
    onOpenSupportEmail(
      `Revision request for shoot #${record.data.id}`,
      `Please assist with revisions for shoot #${record.data.id}.`,
    );
  const handleHoldAction = (record: ClientShootRecord) => {
    const status = (record.summary.workflowStatus || record.summary.status || "").toLowerCase();
    if (status.includes("payment")) {
      navigate("/invoices");
      return;
    }
    if (status.includes("access")) {
      setAccessInfoRecord(record);
      setAccessInfoOpen(true);
      return;
    }
    onOpenSupportEmail("Shoot assistance needed");
  };
  const handleOpenLatestDelivery = async () => {
    const notification = deliveryNotifications.latestUnseen;
    if (!notification) return;
    setClientShootsTab('completed');
    onSetMobileClientTab('shoots');
    await deliveryNotifications.markSeen(notification.id);
    await onOpenDeliveredShoot(notification.shootId);
  };
  const clientEmailNotice = (
    <div className="contents md:flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
      {/* Account notices never sit next to each other - they stack and rotate. */}
      <DashboardNoticeStack
        label="Account notices"
        className="shrink-0 [&_section]:bg-background"
        stackWidthClassName="w-full sm:w-[34rem]"
        equalizeLayerHeights
      >
        <ClientEmailHealthNotice
          email={user?.email}
          emailHealth={normalizeEmailHealth(user?.email_health)}
          onManageEmail={onManageClientEmail}
          onResendVerification={onResendClientVerification}
          resendPending={clientEmailActionPending}
          resendFeedback={clientEmailResendFeedback}
          variant="banner"
        />
        {deliveryNotifications.latestUnseen ? (
          <ClientDeliveryBanner
            latest={deliveryNotifications.latestUnseen}
            unseenCount={deliveryNotifications.unseenCount}
            onOpen={handleOpenLatestDelivery}
          />
        ) : null}
        <ProfileCompletionNotice />
      </DashboardNoticeStack>
    </div>
  );

  const clientShootsContent = (
    <div data-onboarding-target="client-dashboard-shoots" className="flex min-h-0 flex-1 flex-col">
      <ClientMyShoots
        upcoming={clientUpcomingRecords}
        completed={clientCompletedRecords}
        onHold={clientOnHoldRecords}
        currentUserId={user?.id ?? null}
        onSelect={(record) => onSetSelectedShoot(record.summary)}
        onReschedule={handleReschedule}
        onCancel={handleCancelShoot}
        onContactSupport={() => handleContactSupport()}
        onDownload={handleDownloadShoot}
        onRebook={handleRebookShoot}
        onRequestRevision={handleRequestRevision}
        onHoldAction={handleHoldAction}
        onPayment={(record) => {
          setShootToPay(record);
          setPaymentModalOpen(true);
        }}
        onBookNewShoot={() => navigate("/book-shoot")}
        activeRequestCount={activeClientRequestCount + studioRevisions.activeCount}
        requestsLoading={clientRequestsLoading}
        onOpenRequests={onOpenClientRequests}
        activeTab={clientShootsTab}
        onActiveTabChange={setClientShootsTab}
        deliveredUnseenCount={deliveryNotifications.unseenCount}
      />
    </div>
  );

  const clientInvoicesContent = (
    <div
      data-onboarding-target="client-dashboard-invoices"
      className="flex min-h-0 flex-1 flex-col"
    >
      <ClientInvoicesCard
        summary={clientBillingSummary}
        items={canViewClientBillingWidget ? clientBillingData?.items : []}
        loading={clientBillingLoading}
        onViewInvoice={setSelectedClientInvoice}
        onViewAll={() => navigate("/accounting")}
        onPay={() => {
          setSelectedShootsForPayment([]);
          setPaymentSelectionOpen(true);
        }}
      />
    </div>
  );

  const clientMetricsContent = (
    <div data-onboarding-target="client-dashboard-metrics" className="hidden shrink-0 sm:block">
      <RoleMetricTilesCard tiles={clientMetricTiles} />
    </div>
  );

  const clientMobileTabs = [
    { id: "shoots" as const, label: "Shoots", content: clientShootsContent },
    { id: "invoices" as const, label: "Invoices", content: clientInvoicesContent },
  ];

  const clientMobileContent = (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden">
      {clientMetricsContent}
      <DashboardMobileToolbarContext.Provider value={mobileToolbarHost}>
      <Tabs
        value={mobileClientTab}
        onValueChange={(val) => onSetMobileClientTab(val as MobileClientDashboardTab)}
        className={DASHBOARD_MOBILE_SECTION_TABS_CLASS}
      >
        <div
          data-onboarding-target="client-dashboard-mobile-tabs"
          className={cn(DASHBOARD_MOBILE_SECTION_TABS_STICKY_CLASS, 'flex items-center justify-between gap-2')}
        >
          <div className={DASHBOARD_MOBILE_TAB_ROW_CLASS}>
            <TabsList className={cn(DASHBOARD_MOBILE_TAB_LIST_CLASS, "bg-muted/30")}>
              {clientMobileTabs.map((tab) => (
                <TabsTrigger
                  key={tab.id}
                  value={tab.id}
                  className={DASHBOARD_MOBILE_TAB_TRIGGER_CLASS}
                >
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          <div ref={setMobileToolbarHost} data-client-dashboard-mobile-toolbar className="ml-auto flex shrink-0 items-center gap-1" />
        </div>
        {clientMobileTabs.map((tab) => (
          <TabsContent key={tab.id} value={tab.id} className="focus-visible:outline-none flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className={DASHBOARD_MOBILE_SECTION_PANEL_INNER_CLASS}>
              {tab.content}
            </div>
          </TabsContent>
        ))}
      </Tabs>
      </DashboardMobileToolbarContext.Provider>
    </div>
  );

  const clientDesktopContent = (
    <div className="grid grid-cols-1 gap-4 sm:gap-6 md:grid-cols-12 md:items-start">
      <div
        ref={clientDesktopLeftColumnRef}
        data-client-dashboard-left-column="true"
        className="md:col-span-3 flex min-h-0 flex-col gap-4 sm:gap-6 md:sticky md:top-6"
        style={
          clientDesktopShootsHeight
            ? {
                height: `${clientDesktopShootsHeight}px`,
                maxHeight: `${clientDesktopShootsHeight}px`,
              }
            : undefined
        }
      >
        {clientMetricsContent}
        {clientInvoicesContent}
      </div>
      <div
        ref={clientDesktopShootsContainerRef}
        className="md:col-span-9 md:min-h-0 md:sticky md:top-6"
      >
        <div
          className="flex min-h-0 flex-col"
          style={
            clientDesktopShootsHeight
              ? {
                  height: `${clientDesktopShootsHeight}px`,
                  maxHeight: `${clientDesktopShootsHeight}px`,
                }
              : undefined
          }
        >
          {clientShootsContent}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <DashboardLayout>
        <div className={cn(DASHBOARD_MOBILE_PAGE_CLASS, "lg:-mt-3 flex flex-1 min-h-0 flex-col gap-3 overflow-hidden px-2 pb-3 pt-0 sm:gap-4 sm:px-6 sm:pb-6 max-lg:px-0")}>
          <PageHeader
            title={greetingTitle}
            description={DASHBOARD_DESCRIPTION}
            hideIntroOnMobile
            action={clientEmailNotice}
            alignActionTop
          />
          {isMobile ? clientMobileContent : clientDesktopContent}
        </div>
        {/* Keep optional dialogs inside the dashboard email verification gate. */}
        {user?.id && promptsAllowed && shootsReady && !promptsPaused &&
          (!phone || (!permissionsLoading && finishedStack !== String(user.id))) && (
          <ClientCheckin
            key={`checkin-${user.id}-${phone}`}
            mobile={phone ? {
              bookingEligible,
              onBook: openBooking,
              onFinished: () => setFinishedStack(String(user.id)),
            } : undefined}
          />
        )}
        {!phone && (
          <ClientBookingPrompt
            key={`booking-${user?.id}`}
            userId={user?.id}
            ready={shootsReady && !permissionsLoading && promptsAllowed}
            eligible={bookingEligible}
            studioDue={studioDue}
            paused={promptsPaused}
            onBook={openBooking}
          />
        )}
        <DashboardOnboarding
          roleKey="client"
          steps={dashboardOnboardingConfig.client.steps}
          copy={dashboardOnboardingConfig.client.copy}
          overlayOpen={awaitingTerms}
          welcomeOpen={clientOnboarding.welcomeOpen}
          tourOpen={clientOnboarding.tourOpen}
          isMobile={isMobile}
          currentMobileTab={mobileClientTab}
          lastStep={clientOnboarding.onboardingState.lastStep}
          onStart={clientOnboarding.startTour}
          onDismiss={clientOnboarding.dismiss}
          onComplete={(lastStep) => clientOnboarding.complete({ lastStep })}
          onProgress={clientOnboarding.saveProgress}
          onReplay={clientOnboarding.replay}
          onSetMobileTab={(tab) => onSetMobileClientTab(tab as MobileClientDashboardTab)}
          onStepView={clientOnboarding.recordStepView}
          onStepBack={clientOnboarding.recordStepBack}
          onHelpOpened={clientOnboarding.recordHelpOpened}
          onHelpMessage={clientOnboarding.recordHelpMessage}
        />
      </DashboardLayout>
      {shootDetailsModal}
      {selectedClientInvoice && (
        <React.Suspense fallback={null}>
          <LazyInvoiceViewDialog
            isOpen
            onClose={() => setSelectedClientInvoice(null)}
            invoice={toInvoiceViewDialogInvoice(toClientBillingInvoiceViewData(selectedClientInvoice))}
          />
        </React.Suspense>
      )}
      <ClientAccessInfoDialog
        open={accessInfoOpen}
        onOpenChange={(open) => {
          setAccessInfoOpen(open);
          if (!open) setAccessInfoRecord(null);
        }}
        record={accessInfoRecord}
        onSaved={() => refresh()}
      />
      {shootToReschedule && (
        <RescheduleDialog
          shoot={shootToReschedule}
          isOpen={rescheduleDialogOpen}
          onClose={() => {
            setRescheduleDialogOpen(false);
            setShootToReschedule(null);
          }}
          onSuccess={() => {
            refresh();
          }}
        />
      )}

      {/* Payment Modal */}
      <Dialog open={paymentModalOpen} onOpenChange={setPaymentModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-primary" />
              Complete Payment
            </DialogTitle>
            <DialogDescription>
              Secure your booking by completing the payment now.
            </DialogDescription>
          </DialogHeader>

          {shootToPay && (
            <div className="space-y-4 py-4">
              <div className="bg-muted/50 rounded-lg p-4 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Property</span>
                  <span className="font-medium">{shootToPay.summary.addressLine}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Scheduled</span>
                  <span className="font-medium">
                    {(() => {
                      // Date from the intended LOCAL calendar day (never the
                      // absolute instant); time from the fixed shoot time string.
                      const localDay =
                        shootToPay.summary.scheduledLocalDate ?? getShootLocalDate(shootToPay.data);
                      if (!localDay) return "TBD";
                      const datePart = format(parseLocalYmd(localDay), "MMM d, yyyy");
                      const timePart = shootToPay.data.time
                        ? ` at ${formatTimeForDisplay(shootToPay.data.time)}`
                        : "";
                      return `${datePart}${timePart}`;
                    })()}
                  </span>
                </div>
                <div className="flex justify-between text-sm pt-2 border-t">
                  <span className="text-muted-foreground">Balance Due</span>
                  <span className="font-bold text-lg text-green-600">
                    ${shootToPayBalanceDue.toFixed(2)}
                  </span>
                </div>
              </div>

              {shootToPayServiceItems.length > 0 && (
                <div className="rounded-lg border bg-background/70 p-3 space-y-2">
                  <p className="text-xs font-semibold text-muted-foreground">Pay by service</p>
                  <div className="space-y-1.5">
                    {shootToPayServiceItems.map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-3 text-sm">
                        <span className="min-w-0 truncate font-medium">{item.name}</span>
                        <span className="shrink-0 font-semibold text-green-600">${item.balanceDue.toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <p className="text-sm text-muted-foreground text-center">
                Use Pay Now to pay the full order or selected service items.
              </p>
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row gap-2">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => setPaymentModalOpen(false)}
            >
              Pay Later
            </Button>
            <Button
              className="flex-1 bg-green-600 hover:bg-green-700"
              onClick={() => {
                setPaymentModalOpen(false);
                // Open Square Payment Dialog
                setStripePaymentOpen(true);
              }}
            >
              <CreditCard className="h-4 w-4 mr-2" />
              Pay Now
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Square Payment Dialog */}
      {shootToPay && (
        <StripePaymentDialog
          isOpen={stripePaymentOpen}
          onClose={() => {
            setStripePaymentOpen(false);
            setShootToPay(null);
          }}
          amount={(shootToPay.data.payment?.totalQuote ?? 0) - (shootToPay.data.payment?.totalPaid ?? 0)}
          shootId={shootToPay.data.id}
          shootAddress={shootToPay.summary.addressLine}
          shootServices={shootToPay.summary.services?.map((service) => service.label).filter(Boolean) || []}
          serviceItems={shootToPayServiceItems}
          shootDate={shootToPay.data.scheduledDate}
          shootTime={shootToPay.data.time}
          clientName={user?.name}
          clientEmail={user?.email}
          totalQuote={shootToPay.data.payment?.totalQuote}
          totalPaid={shootToPay.data.payment?.totalPaid}
          onPaymentSuccess={() => {
            setStripePaymentOpen(false);
            setShootToPay(null);
            refresh();
            toast({
              title: "Payment successful",
              description: "Your payment has been processed successfully.",
            });
          }}
          clientCanSubmitOfflineIntent
          onOfflineIntentSubmitted={() => {
            setStripePaymentOpen(false);
            setShootToPay(null);
            refresh();
          }}
        />
      )}

      {/* Payment Selection Modal */}
      <ClientInvoiceDialog
        open={paymentSelectionOpen}
        onOpenChange={setPaymentSelectionOpen}
        className="sm:max-w-lg"
        title={
          <span className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-primary" />
              Select Shoots to Pay
          </span>
        }
        description="Choose one or more shoots to pay. You can pay multiple at once."
      >

          {(() => {
            // Get all unpaid shoots
            const allUnpaidShoots = [...clientUpcomingRecords, ...clientCompletedRecords, ...clientOnHoldRecords]
              .filter(record => {
                const balance = (record.data.payment?.totalQuote ?? 0) - (record.data.payment?.totalPaid ?? 0);
                return balance > 1;
              });

            const dueNowShoots = allUnpaidShoots.filter(record => {
              const status = (record.data.workflowStatus || record.data.status || "").toLowerCase();
              return CLIENT_VISIBLE_DELIVERED_STATUS_KEYWORDS.some(s => status.includes(s));
            });
            const upcomingShoots = allUnpaidShoots.filter(record => {
              const status = (record.data.workflowStatus || record.data.status || "").toLowerCase();
              return !CLIENT_VISIBLE_DELIVERED_STATUS_KEYWORDS.some(s => status.includes(s));
            });

            const isSelected = (record: ClientShootRecord) =>
              selectedShootsForPayment.some(s => s.data.id === record.data.id);

            const toggleSelection = (record: ClientShootRecord) => {
              if (isSelected(record)) {
                setSelectedShootsForPayment(prev => prev.filter(s => s.data.id !== record.data.id));
              } else {
                setSelectedShootsForPayment(prev => [...prev, record]);
              }
            };

            const totalSelected = selectedShootsForPayment.reduce((sum, record) => {
              return sum + ((record.data.payment?.totalQuote ?? 0) - (record.data.payment?.totalPaid ?? 0));
            }, 0);

            const renderShootItem = (record: ClientShootRecord) => {
              const balance = (record.data.payment?.totalQuote ?? 0) - (record.data.payment?.totalPaid ?? 0);
              return (
                <label
                  key={record.data.id}
                  className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                    isSelected(record)
                      ? "border-primary bg-primary/5"
                      : "border-border hover:bg-muted/50"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isSelected(record)}
                    onChange={() => toggleSelection(record)}
                    aria-label={`Select ${record.summary.addressLine} for payment`}
                    className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{record.summary.addressLine}</p>
                    <p className="text-xs text-muted-foreground">
                      {(() => {
                        const localDay = record.summary.scheduledLocalDate ?? getShootLocalDate(record.data);
                        return localDay ? format(parseLocalYmd(localDay), "MMM d, yyyy") : "TBD";
                      })()}
                    </p>
                  </div>
                  <span className="font-bold text-green-600">${balance.toFixed(2)}</span>
                </label>
              );
            };

            return (
              <div className="space-y-4 py-2">
                {dueNowShoots.length > 0 && (
                  <div>
                    <h4 className="font-semibold text-sm text-red-600 mb-2 flex items-center gap-2">
                      <span className="w-2 h-2 bg-red-500 rounded-full"></span>
                      Due Now ({dueNowShoots.length})
                    </h4>
                    <div className="space-y-2">
                      {dueNowShoots.map(renderShootItem)}
                    </div>
                  </div>
                )}

                {upcomingShoots.length > 0 && (
                  <div>
                    <h4 className="font-semibold text-sm text-blue-600 mb-2 flex items-center gap-2">
                      <span className="w-2 h-2 bg-blue-500 rounded-full"></span>
                      Upcoming ({upcomingShoots.length})
                    </h4>
                    <div className="space-y-2">
                      {upcomingShoots.map(renderShootItem)}
                    </div>
                  </div>
                )}

                {allUnpaidShoots.length === 0 && (
                  <div className="text-center py-8 text-muted-foreground">
                    <p>No outstanding payments</p>
                  </div>
                )}

                {selectedShootsForPayment.length > 0 && (
                  <div className="border-t pt-4 mt-4">
                    <div className="flex justify-between items-center mb-4">
                      <span className="text-sm text-muted-foreground">
                        {selectedShootsForPayment.length} shoot{selectedShootsForPayment.length > 1 ? "s" : ""} selected
                      </span>
                      <span className="font-bold text-lg text-green-600">
                        Total: ${totalSelected.toFixed(2)}
                      </span>
                    </div>
                    <Button
                      className="w-full bg-green-600 hover:bg-green-700"
                      onClick={() => {
                        setPaymentSelectionOpen(false);
                        if (selectedShootsForPayment.length === 1) {
                          setShootToPay(selectedShootsForPayment[0]);
                          setStripePaymentOpen(true);
                        } else {
                          setMultiPaymentOpen(true);
                        }
                      }}
                    >
                      <CreditCard className="h-4 w-4 mr-2" />
                      Pay ${totalSelected.toFixed(2)}
                    </Button>
                  </div>
                )}
              </div>
            );
          })()}
      </ClientInvoiceDialog>

      {/* Multi-Payment Dialog */}
      {selectedShootsForPayment.length > 1 && (
        <StripePaymentDialog
          isOpen={multiPaymentOpen}
          onClose={() => {
            setMultiPaymentOpen(false);
            setSelectedShootsForPayment([]);
          }}
          amount={selectedShootsForPayment.reduce((sum, record) =>
            sum + ((record.data.payment?.totalQuote ?? 0) - (record.data.payment?.totalPaid ?? 0)), 0
          )}
          shootIds={selectedShootsForPayment.map((record) => String(record.data.id))}
          shootAddress={`${selectedShootsForPayment.length} shoots selected`}
          shootServices={[`${selectedShootsForPayment.length} shoots`]}
          clientName={user?.name}
          clientEmail={user?.email}
          totalQuote={selectedShootsForPayment.reduce((sum, r) => sum + (r.data.payment?.totalQuote ?? 0), 0)}
          totalPaid={selectedShootsForPayment.reduce((sum, r) => sum + (r.data.payment?.totalPaid ?? 0), 0)}
          onPaymentSuccess={() => {
            setMultiPaymentOpen(false);
            setSelectedShootsForPayment([]);
            refresh();
            toast({
              title: "Payment successful",
              description: `Payment for ${selectedShootsForPayment.length} shoots has been processed successfully.`,
            });
          }}
        />
      )}
    </>
  );
};
