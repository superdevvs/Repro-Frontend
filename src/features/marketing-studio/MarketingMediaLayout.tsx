import { lazy, Suspense, useLayoutEffect, useRef } from 'react';
import { Navigate, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, LogOut } from 'lucide-react';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { EmailVerificationNotice } from '@/components/auth/EmailVerificationNotice';
import { useAuth } from '@/components/auth/AuthProvider';
import { canUseListingStudioDashboard, LISTING_STUDIO_QUERY } from '@/utils/listingStudio';
import { StudioMediaProvider } from './media';
import { useStudioPreview } from './StudioPreview';
import { useStudioChrome } from './useStudioChrome';
import { StudioRailContext, useRailState } from './studioRail';
import styles from './StudioSwitcher.module.css';

const ListingDialog = lazy(() => import('@/components/listing-studio/ListingStudioDialog'));

export default function MarketingMediaLayout() {
  const { isImpersonating, stopImpersonating, role, user, isLoading } = useAuth();
  const preview = useStudioPreview();
  useStudioChrome(preview);
  const rail = useRailState();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get('listingStudioTab');
  const dialog =
    !isImpersonating &&
    params.get(LISTING_STUDIO_QUERY) === '1' &&
    canUseListingStudioDashboard(role, user?.secondary_roles);
  const main = useRef<HTMLElement>(null);
  const { pathname, search } = useLocation();
  useLayoutEffect(() => {
    if (main.current) main.current.scrollTop = 0;
  }, [pathname, search]);
  if (isLoading && isImpersonating) return <p role="status">Opening Studio…</p>;
  if (isImpersonating && !preview) return <Navigate to="/dashboard" replace />;
  return (
    <StudioMediaProvider>
      {preview && (
        <div className={styles.previewBar}>
          <Eye size={16} aria-hidden />
          <span>Viewing as {user?.name}</span>
          <strong>Read-only</strong>
          <button type="button" onClick={() => {
            stopImpersonating();
            navigate('/accounts', { replace: true });
          }}>
            <LogOut size={14} aria-hidden /> Exit view
          </button>
        </div>
      )}
      <main ref={main} className={styles.studio} data-preview={preview || undefined} aria-label="Marketing Studio">
        <Suspense
          fallback={
            <p className="p-6 text-sm" role="status">
              Opening Studio…
            </p>
          }
        >
          <ErrorBoundary key={preview ? user?.id + ':' + pathname : pathname}>
            <EmailVerificationNotice>
              <StudioRailContext.Provider value={rail}>
                <Outlet />
              </StudioRailContext.Provider>
            </EmailVerificationNotice>
          </ErrorBoundary>
          {dialog && (
            <ListingDialog
              key={user?.id + search}
              initialTab={tab === 'requests' || tab === 'subscriptions' ? tab : undefined}
              onClose={() => {
                const next = new URLSearchParams(params);
                next.delete(LISTING_STUDIO_QUERY);
                next.delete('listingStudioTab');
                setParams(next, { replace: true });
              }}
            />
          )}
        </Suspense>
      </main>
    </StudioMediaProvider>
  );
}
