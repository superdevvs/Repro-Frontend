import { lazy, Suspense, useLayoutEffect, useRef } from 'react';
import { Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { EmailVerificationNotice } from '@/components/auth/EmailVerificationNotice';
import { useAuth } from '@/components/auth/AuthProvider';
import { canUseListingStudioDashboard, LISTING_STUDIO_QUERY } from '@/utils/listingStudio';
import { StudioMediaProvider } from './media';
import styles from './StudioSwitcher.module.css';

const ListingDialog = lazy(() => import('@/components/listing-studio/ListingStudioDialog'));

export default function MarketingMediaLayout() {
  const { isImpersonating, stopImpersonating, role, user } = useAuth();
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
  return (
    <StudioMediaProvider>
      <main ref={main} className={styles.studio} aria-label="Marketing Studio">
        <Suspense
          fallback={
            <p className="p-6 text-sm" role="status">
              Opening Studio…
            </p>
          }
        >
          {isImpersonating && (
            <button
              className="w-full bg-amber-100 p-3 text-sm text-amber-900"
              onClick={() => {
                stopImpersonating();
                navigate('/accounts', { replace: true });
              }}
            >
              Viewing as {user?.name} · Exit view
            </button>
          )}
          <ErrorBoundary key={pathname}>
            <EmailVerificationNotice>
              <Outlet />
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
