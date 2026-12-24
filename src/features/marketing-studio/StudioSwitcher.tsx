import type { ReactNode } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { Palette, Images, ChartNoAxesCombined } from 'lucide-react';
import { useAuth } from '@/components/auth/AuthProvider';
import { isMarketingStaff } from '@/utils/listingStudio';
import { LISTING_STUDIO_CLIENT_PATH } from '@/config/listingStudio';
import { useStudioMedia } from './media';
import styles from './StudioSwitcher.module.css';

export function StudioSwitcher({
  label,
  children,
  listingId,
}: {
  label?: string;
  children?: ReactNode;
  listingId?: string;
}) {
  const { user, role, isImpersonating } = useAuth();
  const { pathname, search } = useLocation();
  const { selection, openMedia } = useStudioMedia();
  const staff = isMarketingStaff(user?.role ?? role) && !isImpersonating;
  const property = selection[0]?.listingId || listingId || new URLSearchParams(search).get('listing');
  const suffix = property ? '?listing=' + encodeURIComponent(property) : '';
  return (
    <header className={styles.header}>
      <div className={styles.heading}>
        <span>Marketing Studio</span>
        {staff && (
          <NavLink to="/marketing-studio/insights">
            <ChartNoAxesCombined size={16} /> Insights
          </NavLink>
        )}
      </div>
      <nav className={styles.switcher} aria-label="Marketing Studio">
        <Link
          to={'/marketing-studio' + suffix}
          aria-current={pathname.replace(/\/$/, '') === '/marketing-studio' ? 'page' : undefined}
          aria-label="Marketing Studio home"
        >
          Home
        </Link>
        <NavLink to={LISTING_STUDIO_CLIENT_PATH} aria-label="Listings">
          <span>
            Luxury Listing<span className={styles.long}> Studio</span>
          </span>
        </NavLink>
        <NavLink to={'/marketing-studio/social' + suffix} aria-label="Social Media Studio">
          <span>
            Social<span className={styles.long}> Studio</span>
          </span>
        </NavLink>
        <NavLink to={'/marketing-studio/print' + suffix} aria-label="Print Studio">
          <span>
            Print<span className={styles.long}> Studio</span>
          </span>
        </NavLink>
      </nav>
      <div className={styles.actions}>
        <button
          type="button"
          onClick={() => openMedia()}
          aria-label={staff ? 'Media · Select shoot' : 'Media · My shoots'}
        >
          <Images size={16} />
          Media {selection.length > 0 && <b>{selection.length}</b>}
        </button>
        <Link
          to={'/marketing-studio/print?tab=Brand+kit' + (suffix ? '&' + suffix.slice(1) : '')}
          aria-label="Brand Kit"
        >
          <Palette size={16} />
          <span>Brand Kit</span>
        </Link>
      </div>
      {children && (
        <nav className={styles.tabs} aria-label={label}>
          {children}
        </nav>
      )}
    </header>
  );
}
