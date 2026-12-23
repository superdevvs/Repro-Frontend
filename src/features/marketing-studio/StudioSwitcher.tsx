import type { ReactNode } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { Printer, Share2, LayoutGrid, Film, BookOpen, House, ChartNoAxesCombined } from 'lucide-react';
import { useAuth } from '@/components/auth/AuthProvider';
import { isMarketingStaff } from '@/utils/listingStudio';
import { LISTING_STUDIO_CLIENT_PATH } from '@/config/listingStudio';
import styles from './StudioSwitcher.module.css';

export function StudioSwitcher({ label, children, listingId }: {
  label?: string; children?: ReactNode; listingId?: string;
}) {
  const { user, role, isImpersonating } = useAuth();
  const { pathname, search } = useLocation();
  const staff = isMarketingStaff(user?.role ?? role) && !isImpersonating;
  const home = pathname.replace(/\/$/, '') === '/marketing-studio';
  const params = new URLSearchParams(search);
  const publications = params.has('publications');
  const property = listingId || params.get('listing');
  const propertySearch = property ? '?listing=' + encodeURIComponent(property) : '';
  return (
    <header className={styles.header}>
      <div className={styles.heading}>
        <span>Marketing Studio</span>
        {staff && (
          <NavLink to="/marketing-studio/insights">
            <ChartNoAxesCombined size={16} aria-hidden /> Insights
          </NavLink>
        )}
      </div>
      <nav className={styles.switcher} aria-label="Marketing Studio">
        <Link to={'/marketing-studio' + propertySearch} aria-current={home && !publications ? 'page' : undefined}
          aria-label="Marketing Studio home">
          <LayoutGrid /> Home
        </Link>
        <NavLink to={LISTING_STUDIO_CLIENT_PATH + propertySearch}>
          <House /> Listings
        </NavLink>
        <NavLink to={'/marketing-studio/reel' + propertySearch}>
          <Film /> Reels
        </NavLink>
        <Link to={'/marketing-studio' + (propertySearch ? propertySearch + '&' : '?') + 'publications=1'}
          aria-current={home && publications ? 'page' : undefined}>
          <BookOpen /> Slides &amp; books
        </Link>
        <NavLink to={'/marketing-studio/social' + propertySearch} aria-label="Social Media Studio">
          <Share2 /> Social
        </NavLink>
        <NavLink to={'/marketing-studio/print' + propertySearch} aria-label="Print Studio">
          <Printer /> Print
        </NavLink>
      </nav>
      {children && <nav className={styles.tabs} aria-label={label}>{children}</nav>}
    </header>
  );
}
