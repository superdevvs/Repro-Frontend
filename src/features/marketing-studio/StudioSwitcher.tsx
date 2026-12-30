import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowLeft, CalendarDays, ChartNoAxesCombined, CreditCard, FolderOpen, House, Images, Layers,
  LayoutTemplate, Link2, Moon, Palette, Printer, Sun, WandSparkles, Zap,
} from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile';
import { useOptionalTheme } from '@/hooks/useTheme';
import { useAuth } from '@/components/auth/AuthProvider';
import { isMarketingRep, isMarketingStaff } from '@/utils/listingStudio';
import { LISTING_STUDIO_CLIENT_PATH, listingStudioManageHref } from '@/config/listingStudio';
import { useStudioMedia } from './media';
import { DeskShoot } from './DeskHeader';
import { useStudioPreview } from './StudioPreview';
import styles from './StudioSwitcher.module.css';

const root = '/marketing-studio';

export function StudioShootPill() {
  return <DeskShoot />;
}

export function DashboardReturn() {
  return (
    <Link to="/dashboard" className={styles.dashboard}>
      <ArrowLeft size={16} /> Back to dashboard
    </Link>
  );
}

export function StudioSwitcher({
  label, children, listingId, compact = false,
}: {
  label?: string;
  children?: ReactNode;
  listingId?: string;
  /** The listing gallery has its own prompt and mobile navigation. */
  compact?: boolean;
}) {
  const { user, role, isImpersonating } = useAuth();
  const preview = useStudioPreview();
  const { pathname, search } = useLocation();
  const { selection, openMedia } = useStudioMedia();
  const mobile = useIsMobile();
  const theme = useOptionalTheme();
  const staff = isMarketingStaff(user?.role ?? role) && !isImpersonating;
  const rep = isMarketingRep(user?.role ?? role) && !isImpersonating;
  const params = new URLSearchParams(search);
  const property = preview ? undefined : selection[0]?.listingId || listingId || params.get('listing');
  const link = (path: string) => root + path + (property
    ? (path.includes('?') ? '&' : '?') + 'listing=' + encodeURIComponent(property) : '');
  const section = pathname.split('/')[2] || 'home';
  const print = section === 'print';
  const social = section === 'social';
  const tab = params.get('tab');
  const active = print && tab === 'Brand kit' ? 'brand' : section;
  const tabs = [
    ['home', 'Home', 'Marketing Studio home', link(''), House],
    ['social', 'Social', 'Social Media Studio', link(property ? '/social?view=home' : '/social'), Layers],
    ['print', 'Print', 'Print Studio', link('/print'), Printer],
    // The listing parameter opens the photo picker. Selecting the studio should always show ideas.
    ['listing', 'Listing', 'Listings', LISTING_STUDIO_CLIENT_PATH, WandSparkles],
    ['brand', mobile || compact ? 'Brand' : 'Brand kit', 'Brand Kit', link('/print?tab=Brand+kit'), Palette],
  ] as const;
  const primary = (
    <nav className={mobile ? styles.bottom : styles.primary} aria-label="Marketing Studio">
      {tabs.map(([key, title, name, path, Icon]) => (
        <Link key={key} to={path} aria-label={name} aria-current={key === active ? 'page' : undefined} title={title}>
          <Icon size={mobile || compact ? 19 : 17} strokeWidth={1.75} />
          <span>{title}</span>
        </Link>
      ))}
    </nav>
  );
  if (mobile) return compact ? <span className={styles.mobileListing} hidden /> : primary;

  const initials = (user?.name || '').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  const links = social ? [
    ['My designs', '/social?view=recent', FolderOpen, params.get('view') === 'recent'],
    ['Calendar', '/social/calendar', CalendarDays, pathname.endsWith('/calendar')],
    ['Automations', '/social/automations', Zap, pathname.endsWith('/automations')],
    ['Accounts', '/social/accounts', Link2, pathname.endsWith('/accounts')],
  ] as const : print ? [
    ['Projects', '/print?tab=Projects', FolderOpen, tab === 'Projects'],
    ['Templates', '/print?tab=Templates', LayoutTemplate, tab === 'Templates'],
  ] as const : [];
  const targetTheme = theme?.theme === 'dark' ? 'light' : 'dark';
  const themeLabel = 'Switch to ' + targetTheme + ' mode';
  return (
    <>
      <aside className={styles.rail} data-compact={compact || undefined}>
        <Link className={styles.wordmark} to={link('')} aria-label="Marketing Studio">
          <img alt="" src="/REPRO-HQ-icon.png" />
          {!compact && <span>Marketing Studio</span>}
        </Link>
        {!compact && !preview && <DeskShoot inRail />}
        {primary}
        <nav className={styles.secondary} aria-label="Studio shortcuts">
          {links.filter(([, path]) => !preview || path === '/print?tab=Templates').map(([title, path, Icon, current]) => (
            <Link to={link(path)} key={path} aria-current={current ? 'page' : undefined} title={title} aria-label={title}>
              <Icon size={17} /><span>{title}</span>
            </Link>
          ))}
          {!social && !preview && (
            <button type="button" onClick={() => openMedia()} title="Media" aria-label="Media">
              <Images size={17} /><span>Media</span>
            </button>
          )}
          {(compact || preview) && (
            <Link to={staff || rep ? listingStudioManageHref() : LISTING_STUDIO_CLIENT_PATH + '?tab=billing'}
              title="Credits and plans" aria-label="Credits and plans">
              <CreditCard size={17} />{!compact && <span>Credits and plans</span>}
            </Link>
          )}
          {staff && (
            <Link to={root + '/insights'} aria-label="Insights" title="Insights" aria-current={section === 'insights' ? 'page' : undefined}>
              <ChartNoAxesCombined size={17} /><span>Insights</span>
            </Link>
          )}
        </nav>
        <div className={styles.foot}>
          <Link to="/dashboard" aria-label="Back to dashboard" title="Dashboard">
            <ArrowLeft size={16} /><span>Dashboard</span>
          </Link>
          {theme && !preview && (
            <button type="button" onClick={() => theme.setTheme(targetTheme)} aria-label={themeLabel} title={themeLabel}>
              {initials || (targetTheme === 'dark' ? <Moon size={15} /> : <Sun size={15} />)}
            </button>
          )}
        </div>
      </aside>
      {children && <nav className={styles.tabs} aria-label={label}>{children}</nav>}
    </>
  );
}
