import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  CalendarDays, ChartNoAxesCombined, ChevronDown, ChevronRight, FolderOpen, Folders, History,
  House, Images, Layers, LayoutTemplate, Link2, Moon, Palette, PanelLeftClose, PanelLeftOpen,
  Printer, Sun, WandSparkles, Zap, type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/components/auth/AuthProvider';
import { StudioCreditCard } from '@/components/layout/sidebar/StudioCreditCard';
import { useIsMobile } from '@/hooks/use-mobile';
import { usePermission } from '@/hooks/usePermission';
import { useOptionalTheme } from '@/hooks/useTheme';
import { isMarketingRep, isMarketingStaff } from '@/utils/listingStudio';
import { LISTING_STUDIO_CLIENT_PATH } from '@/config/listingStudio';
import { DashboardReturn } from './DashboardReturn';
import { DeskShoot } from './DeskHeader';
import { useStudioMedia } from './media';
import { MobileRobbieDock } from './MobileRobbieDock';
import { briefKey, useReelBrief } from './reels/reelBriefDraft';
import { useStudioPreview } from './StudioPreview';
import { StudioSaved } from './StudioSaved';
import { useStudioRail } from './studioRail';
import styles from './StudioSwitcher.module.css';
import s from './StudioSidebar.module.css';

export { DashboardReturn };
export const StudioShootPill = DeskShoot;

const root = '/marketing-studio';
type Shortcut = [string, string, LucideIcon, boolean];
type Destination = {
  id: string; title: string; label: string; short: string; url: string; icon: LucideIcon; links?: Shortcut[];
};

function Group({ item, active, compact }: { item: Destination; active: boolean; compact: boolean }) {
  const [folded, fold] = useState(false);
  const [dismissed, dismiss] = useState(false);
  const { icon: Icon, title, id, short, label, url, links } = item;
  return (
    <div className={s.group} data-dismissed={dismissed || undefined}
      onMouseLeave={() => dismiss(false)}
      onKeyDown={e => { if (e.key === 'Escape') { e.currentTarget.querySelector('a')?.focus(); dismiss(true); } }}>
      <div className={s.row}>
        <Link className={s.primary} to={url} onFocus={() => dismiss(false)} onClick={() => dismiss(true)}
          aria-label={label} aria-current={active ? 'page' : undefined}>
          <Icon size={compact ? 18 : 17} /><span>{compact ? short : title}</span>
        </Link>
        {!!links?.length && !compact && (
          <button type="button" className={s.disclosure} onClick={() => fold(!folded)} aria-expanded={!folded}
            aria-label={(folded ? 'Show ' : 'Hide ') + title + ' shortcuts'}>
            {folded ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
          </button>
        )}
      </div>
      {!!links?.length && (compact || !folded) && (
        <div className={s.shortcuts}>
          {compact && <strong>{title}</strong>}
          {links.map(([name, path, Glyph, selected]) =>
            <Link key={name} to={path} aria-current={selected ? 'page' : undefined} onClick={() => dismiss(true)}>
              <Glyph size={15} />{name}
            </Link>)}
        </div>
      )}
    </div>
  );
}

type MobileProps = { section: string; property?: string };
function mobileStudio(section: string) {
  if (section === 'social' || section === 'home' || section === 'print' || section === 'listing') return section;
  return 'other';
}

function MobileNavigation({ section, property, storageKey }: MobileProps & { storageKey: string }) {
  const navigate = useNavigate();
  const [draft, write] = useReelBrief(storageKey);
  return <MobileRobbieDock studio={mobileStudio(section)} listing={property} draft={draft} write={write}
    onSubmit={() => navigate(root + '/reel?robbie=1' + (property ? '&listing=' + encodeURIComponent(property) : ''))} />;
}

export function StudioSwitcher({ label, children, listingId, compact: ownDock = false }: {
  label?: string; children?: ReactNode; listingId?: string;
  /** The mobile listing gallery and cinema feed supply their own Robbie prompt. */
  compact?: boolean;
}) {
  const { user, role, isImpersonating } = useAuth();
  const preview = useStudioPreview();
  const { pathname, search } = useLocation();
  const { selection, openMedia } = useStudioMedia();
  const mobile = useIsMobile();
  const theme = useOptionalTheme();
  const { can } = usePermission();
  const section = pathname.split('/')[2] || 'home';
  const { compact, toggle } = useStudioRail(section);
  const params = new URLSearchParams(search);
  const property = preview ? undefined : selection[0]?.listingId || listingId || params.get('listing') || undefined;
  if (mobile) {
    if (ownDock && section === 'listing') return <span className={styles.mobileListing} hidden />;
    if (preview) return <MobileRobbieDock studio={mobileStudio(section)} draft="" write={() => {}} onSubmit={() => {}} readOnly />;
    const storageKey = briefKey(String(user?.id ?? ''), property);
    return <MobileNavigation key={storageKey} section={section} property={property} storageKey={storageKey} />;
  }
  const link = (path: string) => root + path + (property
    ? (path.includes('?') ? '&' : '?') + 'listing=' + encodeURIComponent(property) : '');
  const staff = isMarketingStaff(user?.role ?? role) && !isImpersonating;
  const rep = isMarketingRep(user?.role ?? role) && !isImpersonating;
  const tab = params.get('tab');
  const active = section === 'print' && tab === 'Brand kit' ? 'brand' : section;
  // Listing opens ideas by default. Its listing query explicitly opens the photo picker.
  const history = staff ? (can('ai-editing', 'view') ? '?d=projects' : '') : rep ? '?section=video&d=projects' : '?tab=photos';
  const destinations: Destination[] = [
    { id: 'home', short: 'Home', title: 'Home', label: 'Marketing Studio home', url: link(''), icon: House },
    { id: 'social', short: 'Social', title: 'Social Studio', label: 'Social Media Studio', url: link('/social?view=home'), icon: Layers,
      links: preview ? [] : [
        ['My designs', link('/social?view=recent'), FolderOpen, section === 'social' && params.get('view') === 'recent'],
        ['Calendar', link('/social/calendar'), CalendarDays, pathname.endsWith('/calendar')],
        ['Automations', link('/social/automations'), Zap, pathname.endsWith('/automations')],
        ['Accounts', link('/social/accounts'), Link2, pathname.endsWith('/accounts')],
      ] },
    { id: 'print', short: 'Print', title: 'Print Studio', label: 'Print Studio', url: link('/print'), icon: Printer,
      links: [
        ...(!preview ? [['Projects', link('/print?tab=Projects'), Folders, active === 'print' && tab === 'Projects'] as Shortcut] : []),
        ['Templates', link('/print?tab=Templates'), LayoutTemplate, active === 'print' && tab === 'Templates'],
      ] },
    { id: 'listing', short: 'Listing', title: 'Listing Studio', label: 'Listings', url: LISTING_STUDIO_CLIENT_PATH, icon: WandSparkles,
      links: history && !preview ? [['My edits', LISTING_STUDIO_CLIENT_PATH + history, History,
        section === 'listing' && (tab === 'photos' || params.get('d') === 'projects')]] : [] },
    { id: 'brand', short: 'Brand', title: 'Brand kit', label: 'Brand Kit', url: link('/print?tab=Brand+kit'), icon: Palette },
  ];
  if (staff) destinations.push({ id: 'insights', short: 'Insights', title: 'Insights', label: 'Insights',
    url: root + '/insights', icon: ChartNoAxesCombined });
  const name = user?.name?.trim() || 'Profile';
  const initials = name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  const targetTheme = theme?.theme === 'dark' ? 'light' : 'dark';
  return (
    <>
      <aside className={styles.rail} data-compact={compact || undefined} aria-label="Studio sidebar">
        <div className={s.mast} data-section={section}>
          <DashboardReturn />
          {!compact && <span>Marketing Studio</span>}
        </div>
        <nav className={s.nav} aria-label="Marketing Studio">
          {destinations.map(item => <Group key={item.id} item={item} active={item.id === active} compact={compact} />)}
        </nav>
        {!preview && (
          <div className={s.utilities}>
            <div className={s.library}>
              <button type="button" onClick={() => openMedia()} title="Media" aria-label="Media">
                <Images size={17} /><span>Media</span>
              </button>
              <StudioSaved listingId={property} />
            </div>
            {!isImpersonating && user?.role === 'client' && <StudioCreditCard isCollapsed={compact} />}
          </div>
        )}
        <div className={s.foot}>
          <span className={s.avatar} title={name}>{initials}</span>
          {!compact && <span className={s.name}>{name}</span>}
          {theme && !preview && <button type="button" aria-label={'Switch to ' + targetTheme + ' mode'}
            title={'Switch to ' + targetTheme + ' mode'} onClick={() => theme.setTheme(targetTheme)}>
            {targetTheme === 'light' ? <Sun size={16} /> : <Moon size={16} />}
          </button>}
          <button type="button" onClick={toggle} aria-expanded={!compact}
            aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'} title={compact ? 'Expand sidebar' : 'Collapse sidebar'}>
            {compact ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
        </div>
      </aside>
      {children && <nav className={styles.tabs} aria-label={label}>{children}</nav>}
    </>
  );
}
