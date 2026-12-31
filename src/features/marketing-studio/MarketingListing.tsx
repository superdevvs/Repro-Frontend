import { NavLink, Navigate, Link, useParams, useSearchParams } from 'react-router-dom';
import { FileCheck2, Images, ReceiptText } from 'lucide-react';
import { useAuth } from '@/components/auth/AuthProvider';
import { AppPreloader } from '@/app/AppPreloader';
import { LISTING_STUDIO_CLIENT_PATH, listingStudioManageHref } from '@/config/listingStudio';
import { usePermission } from '@/hooks/usePermission';
import { canViewStudioPricing, studioClientScope } from '@/lib/studioBillingAccess';
import { isMarketingRep, isMarketingStaff } from '@/utils/listingStudio';
import { studioRevisionsDashboardHref } from '@/utils/studioRevisionNavigation';
import ListingStudioClient from '@/pages/ListingStudioClient';
import ListingStudioManage from '@/pages/ListingStudioManage';
import { ListingGallery } from './ListingGallery';
import { StudioSwitcher } from './StudioSwitcher';
import styles from './StudioSwitcher.module.css';

export default function MarketingListing({ manage = false }: { manage?: boolean }) {
  const auth = useAuth();
  const { user, isLoading, isImpersonating } = auth;
  const { clientId } = useParams();
  const [params] = useSearchParams();
  const permission = usePermission();
  if (isLoading) return <AppPreloader />;
  if (!user?.id || user.isActive === false) return <Navigate replace to="/dashboard" />;
  if (!manage && studioClientScope(auth)) return <ListingStudioClient />;
  if (isImpersonating || !canViewStudioPricing(user.role)) return <Navigate replace to="/dashboard" />;
  const staff = isMarketingStaff(user.role);
  const rep = isMarketingRep(user.role);
  const property = params.get('listing');
  const home = !manage && !property && !params.has('preset');
  const search = property ? '?listing=' + encodeURIComponent(property) : '';
  return (
    <div className={styles.page}>
      {home ? <StudioSwitcher compact /> : (
        <StudioSwitcher label="Listing tools">
          <NavLink end to={LISTING_STUDIO_CLIENT_PATH + search}>
            <Images size={16} />
            Photo studio
          </NavLink>
          {rep && <Link to={LISTING_STUDIO_CLIENT_PATH + '?section=video'}>Video editor</Link>}
          {staff && permission.can('ai-editing', 'view') && (
            <Link to={LISTING_STUDIO_CLIENT_PATH + '?section=image'}>Edit with Robbie</Link>
          )}
          <NavLink to={listingStudioManageHref({ search })}>
            <ReceiptText size={16} />
            Plans &amp; accounts
          </NavLink>
          {staff && permission.can('dashboard', 'view') && (
            <Link to={studioRevisionsDashboardHref('')}>
              <FileCheck2 size={16} />
              Studio revisions
            </Link>
          )}
        </StudioSwitcher>
      )}
      {home ? (
        <ListingGallery key={user.id + ':' + user.role} scope={String(user.id)} />
      ) : (
        <div className={styles.inset}>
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
