import { NavLink, Navigate, Link, useParams, useSearchParams } from 'react-router-dom';
import { FileCheck2, Images, ReceiptText } from 'lucide-react';
import { useAuth } from '@/components/auth/AuthProvider';
import { LISTING_STUDIO_CLIENT_PATH, listingStudioManageHref } from '@/config/listingStudio';
import { usePermission } from '@/hooks/usePermission';
import { canViewStudioPricing, studioClientScope } from '@/lib/studioBillingAccess';
import { isMarketingStaff } from '@/utils/listingStudio';
import { studioRevisionsDashboardHref } from '@/utils/studioRevisionNavigation';
import ListingStudioClient from '@/pages/ListingStudioClient';
import ListingStudioManage from '@/pages/ListingStudioManage';
import { ListingGallery } from './ListingGallery';
import { useIsMobile } from '@/hooks/use-mobile';
import { MobileListing } from './MobileListing';
import { DashboardReturn, StudioSwitcher } from './StudioSwitcher';
import styles from './StudioSwitcher.module.css';

export default function MarketingListing({ manage = false }: { manage?: boolean }) {
  const auth = useAuth();
  const mobile = useIsMobile();
  const { user, isLoading, isImpersonating } = auth;
  const { clientId } = useParams();
  const [params] = useSearchParams();
  const permission = usePermission();
  if (isLoading) return <p role="status">Loading Marketing Studio…</p>;
  if (!user?.id || user.isActive === false) return <Navigate replace to="/dashboard" />;
  if (!manage && studioClientScope(auth)) return <ListingStudioClient />;
  if (isImpersonating || !canViewStudioPricing(user.role)) return <Navigate replace to="/dashboard" />;
  const staff = isMarketingStaff(user.role);
  if (!staff && !manage) return <Navigate replace to={listingStudioManageHref()} />;
  const property = params.get('listing');
  const home = mobile && staff && !manage && !property && !params.has('preset') && !params.has('tab');
  const search = property ? '?listing=' + encodeURIComponent(property) : '';
  return (
    <div className={styles.page}>
      {staff ? (
        <StudioSwitcher label="Listing tools">
          <NavLink end to={LISTING_STUDIO_CLIENT_PATH + search}>
            <Images size={16} />
            Photo studio
          </NavLink>
          {permission.can('ai-editing', 'view') && (
            <Link to={LISTING_STUDIO_CLIENT_PATH + '?section=image'}>Edit with Robbie</Link>
          )}
          <NavLink to={listingStudioManageHref({ search })}>
            <ReceiptText size={16} />
            Plans &amp; accounts
          </NavLink>
          {permission.can('dashboard', 'view') && (
            <Link to={studioRevisionsDashboardHref('')}>
              <FileCheck2 size={16} />
              Studio revisions
            </Link>
          )}
        </StudioSwitcher>
      ) : (
        <DashboardReturn />
      )}
      {home ? (
        <div className={styles.hub}>
          <MobileListing />
        </div>
      ) : (
        <div className={styles.inset}>
          {mobile && staff && (
            <Link
              className="inline-flex min-h-11 items-center text-sm font-medium"
              to={LISTING_STUDIO_CLIENT_PATH}
            >
              ‹ Luxury Listing Studio
            </Link>
          )}
          {manage ? (
            <ListingStudioManage clientId={clientId} />
          ) : (
            <ListingGallery key={user.id + ':' + user.role} scope={String(user.id)} />
          )}
        </div>
      )}
    </div>
  );
}
