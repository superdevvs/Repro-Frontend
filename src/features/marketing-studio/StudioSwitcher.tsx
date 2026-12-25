import type { ReactNode } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import {
  House,
  WandSparkles,
  Layers,
  Printer,
  ArrowLeft,
  ChevronDown,
  Palette,
  Images,
  ChartNoAxesCombined,
} from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile';
import { useAuth } from '@/components/auth/AuthProvider';
import { isMarketingStaff } from '@/utils/listingStudio';
import { LISTING_STUDIO_CLIENT_PATH } from '@/config/listingStudio';
import { useStudioMedia } from './media';
import styles from './StudioSwitcher.module.css';

export function StudioShootPill() {
  const { selection, openMedia, restoring } = useStudioMedia();
  const { user, role } = useAuth();
  const photo = selection[0];
  return (
    <button type="button" className={styles.shootPill} onClick={() => openMedia()} disabled={restoring}>
      {photo ? <img alt="" src={photo.thumbnail || photo.url} /> : <Images size={19} />}
      <strong>
        {restoring
          ? 'Restoring photos…'
          : photo?.address ||
            (photo ? 'Selected media' : isMarketingStaff(user?.role ?? role) ? 'Select shoot' : 'My shoots')}
      </strong>
      {photo && <small>{selection.length} selected</small>}
      <ChevronDown size={15} />
    </button>
  );
}

export function DashboardReturn() {
  return (
    <Link to="/dashboard" className={styles.dashboard}>
      <ArrowLeft size={16} />
      Back to dashboard
    </Link>
  );
}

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
  const brand = '/marketing-studio/print?tab=Brand+kit' + (suffix ? '&' + suffix.slice(1) : '');
  const section = pathname.split('/')[2] || 'home';
  const active =
    section === 'print' && new URLSearchParams(search).get('tab') === 'Brand kit' ? 'brand' : section;
  const mobile = useIsMobile();
  if (mobile) {
    const tabs = [
      ['home', 'Home', 'Marketing Studio home', '/marketing-studio' + suffix, House],
      ['listing', 'Listing', 'Listings', LISTING_STUDIO_CLIENT_PATH, WandSparkles],
      ['social', 'Social', 'Social Media Studio', '/marketing-studio/social' + suffix, Layers],
      ['print', 'Print', 'Print Studio', '/marketing-studio/print' + suffix, Printer],
      ['brand', 'Brand', 'Brand Kit', brand, Palette],
    ] as const;
    return (
      <nav className={styles.bottom} aria-label="Marketing Studio">
        {tabs.map(([key, title, name, path, Icon]) => (
          <Link key={key} to={path} aria-label={name} aria-current={key === active ? 'page' : undefined}>
            <span>
              <Icon size={20} strokeWidth={1.8} />
            </span>
            {title}
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <header className={styles.header}>
      <div className={styles.heading}>
        <DashboardReturn />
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
        <Link
          to={'/marketing-studio/print' + suffix}
          aria-label="Print Studio"
          aria-current={active === 'print' ? 'page' : undefined}
        >
          <span>
            Print<span className={styles.long}> Studio</span>
          </span>
        </Link>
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
        <Link to={brand} aria-current={active === 'brand' ? 'page' : undefined} aria-label="Brand Kit">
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
