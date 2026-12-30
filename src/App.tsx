import { canOpenMarketing, isMarketingRep } from '@/utils/listingStudio';
import '@/services/api'; // Register auth/impersonation interceptors before dashboard effects.
import { initializeDashboardInstall } from '@/hooks/useDashboardInstall';
import { AppMediaDialogHosts } from '@/app/AppMediaDialogHosts';
import { AppPreloader } from '@/app/AppPreloader';
import { usePageLoading } from '@/hooks/use-page-loading';

import { EDITOR_DASHBOARD_QUEUE_QUERY_KEY, editorDashboardAccessScope, registerEditorDashboardQueueRefresh } from '@/features/dashboard/editorDashboardQueueCache';
import { registerShootHistoryRefresh, registerShootListRefresh, registerInvoicesRefresh } from '@/realtime/realtimeRefreshBus';
import React, { Suspense, lazy, useEffect, useRef } from 'react'
import { AnimatePresence } from 'framer-motion';
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, Outlet, matchPath, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./components/auth";
import { LoginRedirect } from './components/auth/LoginRedirect';
import { ListingStudioClaimEntry } from './components/listing-studio/ListingStudioClaimEntry';
import { STUDIO_FINANCIAL_QUERY_ROOTS } from '@/lib/studioBillingAccess';
import { FirstLoginLegalAgreementPrompt } from '@/components/auth/FirstLoginLegalAgreementPrompt';
import { PermissionsProvider } from './context/PermissionsContext';
import { ContextualSearchProvider } from '@/components/search/ContextualSearchProvider';
import { BrowserPhoneProvider } from './components/voice/BrowserPhoneProvider';
import { usePermission } from './hooks/usePermission';
import { StaffEmailRoute } from '@/pages/messaging/StaffEmailRoute';
import { isSupportInbox, supportInboxRedirect } from '@/pages/messaging/messagingSupport';
import { UserPreferencesProvider } from './contexts/UserPreferencesContext';
import { RequestManagerProvider, useRequestManager } from './context/RequestManagerContext';
import { StudioRevisionRequestsProvider } from './context/StudioRevisionRequestsContext';
import { PhotographerAssignmentProvider, usePhotographerAssignment } from './context/PhotographerAssignmentContext';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { ClientVisitProvider } from '@/features/checkins/ClientVisitProvider';
import { CRM_ENABLED } from '@/features/crm/featureFlag';
import { DashboardRouteSkeleton } from '@/components/layout/DashboardRouteSkeleton';
import { PageTransition } from '@/components/layout/PageTransition';
import { ResponsiveResizeIndicator } from '@/components/layout/ResponsiveResizeIndicator';
import { useMediaQuery } from '@/hooks/use-media-query';
import { ShootsProvider } from './context/ShootsContext';
import { UploadProvider } from './context/UploadContext';
import { toast } from "./components/ui/use-toast";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { SystemTelemetryProvider } from '@/features/system-overview/SystemTelemetryProvider';
import { startRealtimeListener } from '@/realtime/realtimeListener';
import { subscribeRealtimeEvents } from '@/realtime/realtimeEvents';
import {
  triggerDashboardOverviewRefresh,
  triggerEditingRequestsRefresh,
  triggerShootDetailRefresh,
  triggerShootHistoryRefresh,
  triggerInvoicesRefresh,
  triggerShootListRefresh,
} from '@/realtime/realtimeRefreshBus';
import { renderDevOnlyPublicRoutes } from './app/devOnlyPublicRoutes';
import { canOpenSchedulingSettings, LEGACY_SCHEDULING_SETTINGS_PATH, schedulingSettingsTarget } from '@/config/schedulingSettings';
import { prefetchRoute, routeLoaders, type PrefetchableRoute } from '@/services/routePrefetch';

const Index = lazy(() => import('./pages/Index'));
const Dashboard = lazy(routeLoaders['/dashboard']);
const SearchPage = lazy(() => import('./pages/Search'));
const BookShoot = lazy(routeLoaders['/book-shoot']);
const CopilotConnect = lazy(() => import('./pages/CopilotConnect'));
const CopilotConnections = lazy(() => import('./pages/CopilotConnections'));
const Invoices = lazy(() => import('./pages/Invoices'));
const Settings = lazy(() => import('./pages/Settings'));
const SystemMonitor = lazy(() => import('./pages/SystemMonitor'));
const SchedulingSettings = lazy(() => import('./pages/SchedulingSettings'));
const TourBranding = lazy(() => import('./pages/TourBranding'));
const Accounts = lazy(routeLoaders['/accounts']);
const Availability = lazy(routeLoaders['/availability']);
const Reports = lazy(() => import('./pages/Reports'));
const NotFound = lazy(() => import('./pages/NotFound'));
const ShootHistory = lazy(routeLoaders['/shoot-history']);
const Shared = lazy(() => import('./pages/Shared'));
const PhotographerShootHistory = lazy(() => import('./pages/PhotographerShootHistory'));
const PhotographerAccount = lazy(() => import('./pages/PhotographerAccount'));
const PhotographerAvailability = lazy(() => import('./pages/PhotographerAvailability'));
const ShootDetails = lazy(() => import('./pages/ShootDetails'));
const Profile = lazy(() => import('./pages/Profile'));
const Accounting = lazy(routeLoaders['/accounting']);
const Integrations = lazy(() => import('./pages/Integrations'));
const MlsPublishingQueue = lazy(() => import('./pages/MlsPublishingQueue'));
const PrivateListingPortal = lazy(() => import('./pages/PrivateListingPortal'));
const ListingStudioFreeEdits = lazy(() => import('./pages/ListingStudioFreeEdits'));
const ListingStudioClaim = lazy(() => import('./pages/ListingStudioClaim'));
const MarketingMediaLayout = lazy(() => import('./features/marketing-studio/MarketingMediaLayout'));
const MarketingStudio = lazy(() => import('./features/marketing-studio/MarketingStudio'));
const MarketingListing = lazy(() => import('./features/marketing-studio/MarketingListing'));
const SocialStudio = lazy(() => import('./features/marketing-studio/social/SocialStudio'));
import { LegacyListingRoute } from './features/marketing-studio/LegacyListingRoute';
const ListingStudioPaymentRequest = lazy(() => import('./pages/ListingStudioPaymentRequest'));
const ListingStudioRevisions = lazy(() => import('./pages/ListingStudioRevisions'));
const ExclusiveListingDetails = lazy(() => import('./pages/ExclusiveListingDetails'));
const ChatWithReproAi = lazy(() => import('./pages/ChatWithReproAi'));
const ListingWorkspace = lazy(() => import('./features/marketing-studio/ListingWorkspace'));
const PermissionSettings = lazy(() => import('./pages/PermissionSettings'));
const AddressLookupDemo = lazy(() => import('./components/AddressLookupDemo'));
const ClientPortal = lazy(() => import('./components/clients/ClientPortal'));
const BookShootWithAddressLookup = lazy(() => import('./components/BookShootWithAddressLookup'));
const BrandedPage = lazy(() => import('@/components/tourLinks/BrandedPage').then(module => ({ default: module.BrandedPage })));
const MlsCompliant = lazy(() => import('@/components/tourLinks/MlsCompliant').then(module => ({ default: module.MlsCompliant })));
const GenericMLS = lazy(() => import('@/components/tourLinks/GenericMLS').then(module => ({ default: module.GenericMLS })));
const PublicVideoPage = lazy(() => import('@/components/tourLinks/PublicVideoPage').then(module => ({ default: module.PublicVideoPage })));
const Public3dRedirect = lazy(() => import('@/components/tourLinks/Public3dRedirect').then(module => ({ default: module.Public3dRedirect })));
const CubiCasaScanning = lazy(() => import('./pages/CubiCasaScanning'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const PaymentPage = lazy(() => import('./pages/PaymentPage'));
const AuthenticatedPaymentReturnPage = lazy(() => import('./pages/AuthenticatedPaymentReturnPage'));
const TermsAndConditions = lazy(() => import('./pages/TermsAndConditions'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'));
const ShootArchiveRedirect = lazy(() => import('./pages/ShootArchiveRedirect'));
const ShootShareRedirect = lazy(() => import('./pages/ShootShareRedirect'));
const GuestShootOverview = lazy(() => import('./pages/GuestShootOverview'));

// Messaging pages
const MessagingOverview = lazy(() => import('./pages/messaging/MessagingOverview'));
const EmailInbox = lazy(() => import('./pages/messaging/EmailInbox'));
const EmailCompose = lazy(() => import('./pages/messaging/EmailCompose'));
const Templates = lazy(() => import('./pages/messaging/Templates'));
const Automations = lazy(() => import('./pages/messaging/Automations'));
const AutomationWorkflowEditor = lazy(() => import('./pages/messaging/AutomationWorkflowEditor'));
const EmailRecovery = lazy(() => import('./pages/messaging/EmailRecovery'));
const SmsCenter = lazy(() => import('./pages/messaging/SmsCenter'));
const MessagingSettings = lazy(() => import('./pages/messaging/MessagingSettings'));
const CallsLayout = lazy(() => import('./pages/voice/CallsLayout'));

// Sales CRM (own layout under /crm) and its public pages
const CrmApp = lazy(() => import('./features/crm/CrmApp'));
const CrmCareersPage = lazy(() => import('./features/crm/public/CareersPage'));
const CrmPublicQuotePage = lazy(() => import('./features/crm/public/PublicQuotePage'));
const CrmUnsubscribePage = lazy(() => import('./features/crm/public/UnsubscribePage'));

// Lazy-load modals
const RequestManagerModal = lazy(() => import('./components/requests/RequestManagerModal').then(module => ({ default: module.RequestManagerModal })));
const PhotographerAssignmentModal = lazy(() => import('./components/photographers/PhotographerAssignmentModal').then(module => ({ default: module.PhotographerAssignmentModal })));

// Create a new QueryClient instance with optimized defaults for caching
const isRateLimitedQueryError = (error: unknown) => {
  const status = (error as { response?: { status?: number }; status?: number } | null)?.response?.status
    ?? (error as { status?: number } | null)?.status;
  return status === 429;
};

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      // One retry for transient faults; never retry 429 (amplifies shared-edge storms).
      retry: (failureCount, error) => failureCount < 1 && !isRateLimitedQueryError(error),
      staleTime: 30 * 1000, // Data is fresh for 30 seconds
      gcTime: 5 * 60 * 1000, // Cache for 5 minutes (formerly cacheTime)
    },
  },
});

const DashboardRouteFallback = () => {
  usePageLoading(true);
  const location = useLocation();

  if (location.pathname === '/chat-with-reproai') {
    return null;
  }

  return <DashboardRouteSkeleton pathname={location.pathname} search={location.search} />;
};

const getDashboardLayoutClassName = (
  pathname: string,
  { lockAvailabilityMain }: { lockAvailabilityMain: boolean },
) => {
  if (pathname === '/chat-with-reproai') {
    return '!p-0 !pb-0 !min-h-0';
  }

  if (pathname === '/availability' || matchPath('/shoot-history', pathname)) {
    // DashboardLayout locks main scroll + hides footer at xl+ for Availability
    // and Shoot History calendar fill. Keep !min-h-0 always; !overflow-hidden is
    // belt-and-suspenders for xl while phones/tablets stay scrollable.
    return `!min-h-0${lockAvailabilityMain ? ' !overflow-hidden' : ''}`;
  }

  if (pathname.startsWith('/shoots/')) {
    return '!p-0';
  }

  if (pathname === '/messaging/sms') {
    return '!overflow-hidden';
  }

  return undefined;
};

const DashboardShell = () => {
  const location = useLocation();
  const lockAvailabilityMain = useMediaQuery('(min-width: 1280px)');

  return (
    <DashboardLayout className={getDashboardLayoutClassName(location.pathname, { lockAvailabilityMain })}>
      <Suspense fallback={<DashboardRouteFallback />}>
        <Outlet />
      </Suspense>
    </DashboardLayout>
  );
};

function LegacyEditingLink() {
  const { search, hash } = useLocation();
  const { role, user } = useAuth();
  const home = !search && !canOpenMarketing(user?.role ?? role) ? '?section=image' : search;
  return <Navigate replace to={'/marketing-studio/listing' + home + hash} />;
}

function ListingEntry() {
  const query = new URLSearchParams(useLocation().search);
  const { user, isImpersonating } = useAuth();
  if (isImpersonating) return <MarketingListing />;
  // Preserve the original permission boundary for staff workspaces and shoot links.
  if (['workspace', 'section', 'rec', 'wf', 'd'].some(key => query.has(key))) {
    if (isMarketingRep(user?.role)) {
      if (!user?.id || !canOpenMarketing(user.role, isImpersonating, user.isActive)) {
        return <Navigate replace to="/dashboard" />;
      }
      // Card checkout returns with only the workspace ID. The server checks ownership and preset.
      return query.get('workspace') || query.get('section') === 'video'
        ? <ListingWorkspace videoOnly />
        : <Navigate replace to="/marketing-studio/listing" />;
    }
    return <PermissionRoute resource="ai-editing"><ListingWorkspace /></PermissionRoute>;
  }
  return <MarketingListing />;
}

function LegacySchedulingSettingsRoute() {
  const { role } = useAuth();
  const { can } = usePermission();
  const { search, hash } = useLocation();
  if (!canOpenSchedulingSettings(role)) return <Navigate to="/dashboard" replace />;
  if (can('settings', 'view')) return <Navigate to={schedulingSettingsTarget(search, hash)} replace />;
  return <SchedulingSettings />;
}

const RobbieRouteTracker = () => {
  const location = useLocation();

  useEffect(() => {
    if (location.pathname === '/chat-with-reproai') return;
    try {
      sessionStorage.setItem('robbie_last_route', location.pathname);
    } catch (error) {
      // Ignore storage errors (private mode, blocked storage, etc.)
    }
  }, [location.pathname]);

  return null;
};

// Protected route component
const ProtectedRoute = ({
  children,
  loadingFallback = <AppPreloader />,
}: {
  children: JSX.Element;
  loadingFallback?: React.ReactNode;
}) => {
  const { isAuthenticated, isLoading } = useAuth();

  // Show loading state if auth is still initializing
  if (isLoading) {
    return <>{loadingFallback}</>;
  }

  // Silently redirect to login - no toast notification needed
  if (!isAuthenticated) {
    return <><AppPreloader /><LoginRedirect /></>;
  }

  return children;
};

const PermissionRoute = ({
  children,
  resource,
  action = 'view',
  fallbackTo = '/dashboard',
  loadingFallback = <DashboardRouteFallback />,
  preloadPath,
}: {
  children: JSX.Element;
  resource: string;
  action?: string;
  fallbackTo?: string;
  loadingFallback?: React.ReactNode;
  preloadPath?: PrefetchableRoute;
}) => {
  const { isAuthenticated, isLoading: authLoading, role } = useAuth();
  const { can, isLoading: permissionsLoading } = usePermission();
  const denyNotifiedRef = useRef(false);
  const isAvailabilityRouteBlockedForClient =
    role === 'client' && resource === 'availability';
  const hasPermission = !isAvailabilityRouteBlockedForClient && can(resource, action);

  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    if (permissionsLoading) {
      if (preloadPath && !isAvailabilityRouteBlockedForClient) prefetchRoute(preloadPath);
      return;
    }
    if (hasPermission) {
      denyNotifiedRef.current = false;
      return;
    }
    if (denyNotifiedRef.current) return;
    denyNotifiedRef.current = true;
    toast({
      title: "Access Denied",
      description: "You don't have permission to access this page.",
      variant: "destructive",
    });
  }, [action, authLoading, hasPermission, isAuthenticated, isAvailabilityRouteBlockedForClient, permissionsLoading, preloadPath, resource]);

  if (authLoading || permissionsLoading) {
    return <>{loadingFallback}</>;
  }

  if (!isAuthenticated) {
    return <LoginRedirect />;
  }

  if (!hasPermission) {
    return <Navigate to={fallbackTo} replace />;
  }

  return children;
};

// Wrapper for Dashboard route with RequestManager and PhotographerAssignment contexts
const DashboardWrapper = ({ children }: { children: React.ReactNode }) => {
  const { isOpen: isRequestManagerOpen } = useRequestManager();
  const { isOpen: isPhotoModalOpen } = usePhotographerAssignment();

  return (
    <>
      {isRequestManagerOpen && (
        <Suspense fallback={null}>
          <RequestManagerModal />
        </Suspense>
      )}
      {isPhotoModalOpen && (
        <Suspense fallback={null}>
          <PhotographerAssignmentModal />
        </Suspense>
      )}
      {children}
    </>
  );
};

function PerformanceCacheScope() {
  const { user, role, isImpersonating, originalUser } = useAuth();
  const client = useQueryClient();
  const scope = editorDashboardAccessScope(user?.id, role, isImpersonating, originalUser?.id);
  const prior = useRef(scope);
  useEffect(() => {
    const invalidateShoots = () => { void client.invalidateQueries({ queryKey: ['shoot-history'], refetchType: 'none' }); };
    const invalidateInvoices = () => { void client.invalidateQueries({ queryKey: ['accounting-performance'], refetchType: 'none' }); invalidateShoots(); };
    const dispose = [
      registerShootHistoryRefresh(invalidateShoots),
      registerShootListRefresh(invalidateShoots),
      registerEditorDashboardQueueRefresh(client),
      registerInvoicesRefresh(invalidateInvoices),
    ];
    return () => dispose.forEach(fn => fn());
  }, [client]);
  useEffect(() => {
    if (prior.current !== scope) {
      for (const key of ['shoot-history', 'accounting-performance', 'shootFiles', 'dashboardOverview', 'crm', ...STUDIO_FINANCIAL_QUERY_ROOTS]) {
        void client.cancelQueries({ queryKey: [key] });
        client.removeQueries({ queryKey: [key] });
      }
      const previousEditorQueue = { queryKey: [...EDITOR_DASHBOARD_QUEUE_QUERY_KEY, prior.current] };
      void client.cancelQueries(previousEditorQueue);
      client.removeQueries(previousEditorQueue);
      prior.current = scope;
    }
  }, [client, scope]);
  return null;
}

// Wrapper retained for route compatibility; ShootsProvider now sits above AppRoutes.
const ShootRoutesWrapper = ({ children }: { children: React.ReactNode }) => {
  return <>{children}</>;
};

const RealtimeBridge = () => {
  const { isAuthenticated, role, user } = useAuth();

  useEffect(() => {
    if (!isAuthenticated) return;
    let cleanup: (() => void) | undefined;
    let cancelled = false;

    startRealtimeListener({ role, userId: user?.id ?? null }).then((stop) => {
      if (cancelled) {
        stop?.();
        return;
      }
      cleanup = stop;
    });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [isAuthenticated, role, user?.id]);

  useEffect(() =>
    subscribeRealtimeEvents((event) => {
      switch (event.type) {
        case 'shoot.updated':
        case 'shoot.assigned':
          triggerDashboardOverviewRefresh();
          triggerShootListRefresh();
          triggerShootHistoryRefresh();
          triggerShootDetailRefresh(event.shootId);
          break;
        case 'request.updated':
          triggerDashboardOverviewRefresh();
          triggerEditingRequestsRefresh();
          triggerShootDetailRefresh(event.shootId);
          break;
        case 'invoice.paid':
          triggerDashboardOverviewRefresh();
          triggerInvoicesRefresh();
          triggerShootListRefresh();
          triggerShootHistoryRefresh();
          triggerShootDetailRefresh(event.shootId);
          break;
        default:
          break;
      }
    }),
  []);

  return null;
};

// Routes wrapper with auth provider
const AppRoutes = () => {
  const location = useLocation();
  // A property or unit search change needs a fresh tour manifest and viewer.
  const propertyTourKey = location.pathname + location.search;

  return (
    <Suspense fallback={<AppPreloader />}>
      <AnimatePresence mode="wait">
      <Routes location={location}>
      <Route path="/" element={
        <PageTransition>
          <Index />
        </PageTransition>
      } />
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route path="/copilot/connect" element={<ProtectedRoute><CopilotConnect /></ProtectedRoute>} />
      <Route path="/copilot/connections" element={<ProtectedRoute><CopilotConnections /></ProtectedRoute>} />
      <Route path="/listing-studio/claim" element={<ListingStudioClaimEntry><ProtectedRoute><ListingStudioClaim /></ProtectedRoute></ListingStudioClaimEntry>} />
      {import.meta.env.DEV ? renderDevOnlyPublicRoutes() : null}

      {/* Legacy paths preserve client bookmarks; source IDs resolve on the server. */}
      <Route path="/tour/MLS/:legacyTourFile" caseSensitive element={
        <PageTransition><MlsCompliant key={propertyTourKey} legacyPath /></PageTransition>
      } />
      <Route path="/tour/:legacyTourFile" caseSensitive element={
        <PageTransition><BrandedPage key={propertyTourKey} legacyPath /></PageTransition>
      } />
      {/* Public client-facing tour pages (accept ?shootId=) */}
      <Route path="/tour/branded" element={
        <PageTransition>
          <BrandedPage key={propertyTourKey} />
        </PageTransition>
      } />
      <Route path="/tour/mls" element={
        <PageTransition>
          <MlsCompliant key={propertyTourKey} />
        </PageTransition>
      } />
      <Route path="/tour/g-mls" element={
        <PageTransition>
          <GenericMLS key={propertyTourKey} />
        </PageTransition>
      } />
      <Route path="/tour/video/branded" element={
        <PageTransition>
          <PublicVideoPage variant="branded" />
        </PageTransition>
      } />
      <Route path="/tour/video/mls" element={
        <PageTransition>
          <PublicVideoPage variant="mls" />
        </PageTransition>
      } />
      <Route path="/tour/video/generic" element={
        <PageTransition>
          <PublicVideoPage variant="generic" />
        </PageTransition>
      } />
      <Route path="/tour/3d/branded" element={
        <PageTransition>
          <Public3dRedirect variant="branded" />
        </PageTransition>
      } />
      <Route path="/tour/3d/mls" element={
        <PageTransition>
          <Public3dRedirect variant="mls" />
        </PageTransition>
      } />
      {/* Public client portal so clients can share their link */}
      <Route path="/client-portal" element={
        <PageTransition>
          <ClientPortal />
        </PageTransition>
      } />
      {/* Public password reset page */}
      <Route path="/reset-password" element={
        <PageTransition>
          <ResetPassword />
        </PageTransition>
      } />
      {/* Public payment page */}
      <Route path="/payment/:token" element={
        <PageTransition>
          <PaymentPage />
        </PageTransition>
      } />
      <Route path="/payment-return/shoot/:shootId" element={
        <ProtectedRoute>
          <PageTransition>
            <AuthenticatedPaymentReturnPage />
          </PageTransition>
        </ProtectedRoute>
      } />
      <Route path="/terms-and-conditions" element={
        <PageTransition>
          <TermsAndConditions />
        </PageTransition>
      } />
      <Route path="/privacy-policy" element={
        <PageTransition>
          <PrivacyPolicy />
        </PageTransition>
      } />
      <Route path="/share/:token" element={
        <PageTransition>
          <ShootShareRedirect />
        </PageTransition>
      } />
      <Route path="/guest/shoot/:token" element={<GuestShootOverview />} />
      {/* Unsubscribe links in old emails keep working even with the CRM switched off. */}
      <Route path="/unsubscribe/:token" element={<CrmUnsubscribePage />} />
      {CRM_ENABLED && <Route path="/careers" element={<CrmCareersPage />} />}
      {CRM_ENABLED && <Route path="/careers/:slug" element={<CrmCareersPage />} />}
      {CRM_ENABLED && <Route path="/q/:token" element={<CrmPublicQuotePage />} />}
      {CRM_ENABLED && <Route path="/crm/*" element={
        <ProtectedRoute>
          <PermissionRoute resource="crm-contacts"><CrmApp /></PermissionRoute>
        </ProtectedRoute>
      } />}
      <Route path="/download/media" element={
        <PageTransition>
          <ShootArchiveRedirect />
        </PageTransition>
      } />
       <Route path="/tours/branded" element={
        // <ProtectedRoute>
          <PageTransition>
            <BrandedPage key={propertyTourKey} />
          </PageTransition>
        // </ProtectedRoute>
      } />

       <Route path="/tours/mls" element={
        // <ProtectedRoute>
          <PageTransition>
            <MlsCompliant key={propertyTourKey} />
          </PageTransition>
        // </ProtectedRoute>
      } />

       <Route path="/tours/g-mls" element={
        // <ProtectedRoute>
          <PageTransition>
            <GenericMLS key={propertyTourKey} />
          </PageTransition>
        // </ProtectedRoute>
       } />

      <Route element={<ProtectedRoute><MarketingMediaLayout /></ProtectedRoute>}>
        <Route path="/marketing-studio/:format?/:projectId?" element={<MarketingStudio />} />
        <Route path="/marketing-studio/listing" element={<ListingEntry />} />
        <Route path="/marketing-studio/listing/manage/:clientId?" element={<MarketingListing manage />} />
        <Route path="/listing-studio" element={<LegacyListingRoute />} />
        <Route path="/marketing-studio/social/*" element={<SocialStudio />} />
        <Route path="/ai-editing" element={<LegacyEditingLink />} />
      </Route>
      <Route element={
        <ProtectedRoute>
          <DashboardShell />
        </ProtectedRoute>
      }>
      <Route path="/search" element={<ProtectedRoute loadingFallback={<DashboardRouteFallback />}><SearchPage /></ProtectedRoute>} />
      <Route path="/listing-studio/free-edits" element={<PermissionRoute resource="support"><ListingStudioFreeEdits /></PermissionRoute>} />
      <Route path="/listing-studio/manage/:clientId?" element={<LegacyListingRoute manage />} />
      <Route path="/listing-studio/payment-requests/:requestId" element={<ListingStudioPaymentRequest />} />
      <Route path="/listing-studio/revisions" element={<ListingStudioRevisions />} />
      <Route path="/dashboard" element={
        <PermissionRoute resource="dashboard" fallbackTo="/" preloadPath="/dashboard">
          <ShootRoutesWrapper>
            <RequestManagerProvider><StudioRevisionRequestsProvider>
              <PhotographerAssignmentProvider>
                <DashboardWrapper>
                  <Dashboard />
                </DashboardWrapper>
              </PhotographerAssignmentProvider>
            </StudioRevisionRequestsProvider></RequestManagerProvider>
          </ShootRoutesWrapper>
        </PermissionRoute>
      } />
      {/* The optional trailing segment is the property address slug
          (/shoots/86/7319-golden-horseshoe-ct). Only :id resolves the shoot;
          the page rewrites a missing or stale slug once the shoot loads. */}
      <Route path="/shoots/:id/:slug?" element={
        <PermissionRoute resource="shoots">
          <ShootRoutesWrapper>
            <ShootDetails />
          </ShootRoutesWrapper>
        </PermissionRoute>
      } />
      {/* Safe redirect for stray navigations to the non-existent bare /shoots route.
          Placed alongside /shoots/:id; distinct path so it does not shadow the detail route. */}
      <Route path="/shoots" element={<Navigate to="/shoot-history" replace />} />
      <Route path="/book-shoot" element={
        <PermissionRoute resource="book-shoot" action="create" preloadPath="/book-shoot">
          <ShootRoutesWrapper>
            <BookShoot />
          </ShootRoutesWrapper>
        </PermissionRoute>
      } />
      <Route path="/shoot-history" element={
        <PermissionRoute resource="shoots" preloadPath="/shoot-history">
          <ShootRoutesWrapper>
            <ShootHistory />
          </ShootRoutesWrapper>
        </PermissionRoute>
      } />
      <Route path="/shared" element={
        <ProtectedRoute loadingFallback={<DashboardRouteFallback />}>
          <ShootRoutesWrapper>
            <Shared />
          </ShootRoutesWrapper>
        </ProtectedRoute>
      } />
      <Route path="/invoices" element={
        <PermissionRoute resource="invoices">
          <Invoices />
        </PermissionRoute>
      } />
      <Route path="/accounting" element={
        <PermissionRoute resource="accounting">
          <ShootRoutesWrapper>
            <Accounting />
          </ShootRoutesWrapper>
        </PermissionRoute>
      } />
      <Route path="/accounts" element={
        <PermissionRoute resource="accounts" preloadPath="/accounts">
          <ShootRoutesWrapper>
            <Accounts />
          </ShootRoutesWrapper>
        </PermissionRoute>
      } />
      <Route path="/admin/service-areas" element={
        <PermissionRoute resource="accounts">
          <Navigate to="/settings?tab=service-areas" replace />
        </PermissionRoute>
      } />
      <Route path="/availability" element={
        <PermissionRoute resource="availability" preloadPath="/availability">
          <ShootRoutesWrapper>
            <Availability />
          </ShootRoutesWrapper>
        </PermissionRoute>
      } />
      <Route path="/reports" element={
        <PermissionRoute resource="reports">
          <Reports />
        </PermissionRoute>
      } />
      <Route path="/settings" element={
        <PermissionRoute resource="settings">
          <Settings />
        </PermissionRoute>
      } />
      <Route path="/system-monitor" element={
        <PermissionRoute resource="settings"><SystemMonitor /></PermissionRoute>
      } />
      <Route path="/chat-with-reproai" element={
        <PermissionRoute resource="robbie">
          <ChatWithReproAi />
        </PermissionRoute>
      } />
      <Route path="/support" element={<Navigate to={supportInboxRedirect(location.search, location.hash)} replace />} />
      <Route path={LEGACY_SCHEDULING_SETTINGS_PATH} element={
        <PermissionRoute resource="scheduling-settings">
          <LegacySchedulingSettingsRoute />
        </PermissionRoute>
      } />
      <Route path="/tour-branding" element={
        <PermissionRoute resource="tour-branding">
          <TourBranding />
        </PermissionRoute>
      } />
      <Route path="/profile" element={
        <PermissionRoute resource="profile">
          <Profile />
        </PermissionRoute>
      } />
      <Route path="/integrations" element={
        <PermissionRoute resource="integrations">
          <Integrations />
        </PermissionRoute>
      } />
      <Route path="/admin/integrations" element={
        <PermissionRoute resource="integrations">
          <Integrations />
        </PermissionRoute>
      } />
      <Route path="/admin/mls-queue" element={
        <PermissionRoute resource="integrations">
          <MlsPublishingQueue />
        </PermissionRoute>
      } />
      <Route path="/portal" element={
        <PermissionRoute resource="portal">
          <PrivateListingPortal />
        </PermissionRoute>
      } />
      <Route path="/exclusive-listings/:id" element={
        <PermissionRoute resource="portal">
          <ExclusiveListingDetails />
        </PermissionRoute>
      } />
      <Route path="/photographer-history" element={
        <PermissionRoute resource="shoots">
          <ShootRoutesWrapper>
            <PhotographerShootHistory />
          </ShootRoutesWrapper>
        </PermissionRoute>
      } />
      <Route path="/photographer-account" element={
        <PermissionRoute resource="profile">
          <ShootRoutesWrapper>
            <PhotographerAccount />
          </ShootRoutesWrapper>
        </PermissionRoute>
      } />
      <Route path="/photographer-availability" element={
        <PermissionRoute resource="availability">
          <PhotographerAvailability />
        </PermissionRoute>
      } />
      <Route path="/coupons" element={
        <PermissionRoute resource="coupons">
          <Navigate to="/settings?tab=coupons" replace />
        </PermissionRoute>
      } />
      {/* CubiCasa mobile scanning - photographers and admins only */}
      <Route path="/cubicasa-scanning" element={
        <PermissionRoute resource="cubicasa-scanning">
          <CubiCasaScanning />
        </PermissionRoute>
      } />
      {/* New permissions settings route */}
      <Route path="/permissions" element={
        <PermissionRoute resource="permissions-manager">
          <PermissionSettings />
        </PermissionRoute>
      } />
      {/* Support is available by permission; ordinary email is a staff workspace. */}
      <Route path="/messaging/email/inbox" element={
        isSupportInbox(location.search) ? <PermissionRoute resource="support"><EmailInbox /></PermissionRoute> :
        <StaffEmailRoute><PermissionRoute resource="messaging-email"><EmailInbox /></PermissionRoute></StaffEmailRoute>
      } />
      <Route path="/messaging/email/compose" element={
        <StaffEmailRoute compose><PermissionRoute resource="messaging-compose" action="create">
          <EmailCompose />
        </PermissionRoute></StaffEmailRoute>
      } />
      {/* Messaging routes - Overview, Templates, Automations, SMS, Settings only for admins */}
      <Route path="/messaging" element={
        <StaffEmailRoute><PermissionRoute resource="messaging-overview">
          <MessagingOverview />
        </PermissionRoute></StaffEmailRoute>
      } />
      <Route path="/messaging/overview" element={
        <StaffEmailRoute><PermissionRoute resource="messaging-overview">
          <MessagingOverview />
        </PermissionRoute></StaffEmailRoute>
      } />
      <Route path="/messaging/email/templates" element={
        <StaffEmailRoute><PermissionRoute resource="messaging-templates">
          <Templates />
        </PermissionRoute></StaffEmailRoute>
      } />
      <Route path="/messaging/email/automations" element={
        <StaffEmailRoute><PermissionRoute resource="messaging-automations">
          <Automations />
        </PermissionRoute></StaffEmailRoute>
      } />
      <Route path="/messaging/email/automations/new" element={
        <StaffEmailRoute><PermissionRoute resource="messaging-automations">
          <AutomationWorkflowEditor />
        </PermissionRoute></StaffEmailRoute>
      } />
      <Route path="/messaging/email/automations/:automationId" element={
        <StaffEmailRoute><PermissionRoute resource="messaging-automations">
          <AutomationWorkflowEditor />
        </PermissionRoute></StaffEmailRoute>
      } />
      <Route path="/messaging/email/recovery" element={
        <StaffEmailRoute><PermissionRoute resource="messaging-overview">
          <EmailRecovery />
        </PermissionRoute></StaffEmailRoute>
      } />
      <Route path="/messaging/sms" element={
        <PermissionRoute resource="messaging-sms">
          <SmsCenter />
        </PermissionRoute>
      } />
      <Route path="/calls/*" element={
        <PermissionRoute resource="voice-calls">
          <CallsLayout />
        </PermissionRoute>
      } />
      <Route path="/messaging/settings" element={
        <StaffEmailRoute><PermissionRoute resource="messaging-settings">
          <MessagingSettings />
        </PermissionRoute></StaffEmailRoute>
      } />
      {/* Address lookup testing routes */}
      <Route path="/address-lookup-demo" element={
        <ProtectedRoute loadingFallback={<DashboardRouteFallback />}>
          <PageTransition>
            <AddressLookupDemo />
          </PageTransition>
        </ProtectedRoute>
      } />
      <Route path="/book-shoot-enhanced" element={
        <ProtectedRoute loadingFallback={<DashboardRouteFallback />}>
          <PageTransition>
            <BookShootWithAddressLookup />
          </PageTransition>
        </ProtectedRoute>
      } />
      </Route>
      <Route path="*" element={
        <PageTransition>
          <NotFound />
        </PageTransition>
      } />

    </Routes>
    </AnimatePresence>
    </Suspense>
  );
};

function App() {
  useEffect(() => { initializeDashboardInstall(); }, []);
  return (
    <div className="app-root">
      <div className="app-shell">
        <QueryClientProvider client={queryClient}>
            <TooltipProvider>
              <Toaster />
              <Sonner position="top-right" closeButton richColors />
              <BrowserRouter>
                <RobbieRouteTracker />
                <AuthProvider>
                  <PerformanceCacheScope />
                  <UserPreferencesProvider>
                    <PermissionsProvider>
                      <ContextualSearchProvider>
                      <BrowserPhoneProvider>
                      <ShootsProvider>
                        <UploadProvider>
                          <AppMediaDialogHosts />
                          <SystemTelemetryProvider>
                            <RealtimeBridge />
                            <FirstLoginLegalAgreementPrompt />
                            <ResponsiveResizeIndicator />
                            <ErrorBoundary>
                              <ClientVisitProvider>
                                <AppRoutes />
                              </ClientVisitProvider>
                            </ErrorBoundary>
                          </SystemTelemetryProvider>
                        </UploadProvider>
                      </ShootsProvider>
                      </BrowserPhoneProvider>
                      </ContextualSearchProvider>
                    </PermissionsProvider>
                  </UserPreferencesProvider>
                </AuthProvider>
              </BrowserRouter>
            </TooltipProvider>
          </QueryClientProvider>
      </div>
    </div>
  );
}

export default App;
