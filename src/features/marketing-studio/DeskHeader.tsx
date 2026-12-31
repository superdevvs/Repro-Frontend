import type { ReactNode } from 'react';
import { CalendarDays, ChevronDown, FolderOpen, Images, Plus, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/components/auth/AuthProvider';
import { useIsMobile } from '@/hooks/use-mobile';
import { isMarketingStaff } from '@/utils/listingStudio';
import { useStudioMedia } from './media';
import { useStudioPreview } from './StudioPreview';
import { DashboardReturn } from './DashboardReturn';
import s from './StudioSwitcher.module.css';

export function DeskShoot() {
  const { selection, openMedia, restoring } = useStudioMedia();
  const { user, role } = useAuth();
  const preview = useStudioPreview();
  if (preview) return null;
  const photo = selection[0];
  const label = isMarketingStaff(user?.role ?? role) ? 'Select shoot' : 'My shoots';
  return (
    <button type="button" className={s.shootPill} title={photo?.address || label}
      onClick={() => openMedia()} disabled={restoring}>
      {photo
        ? <img alt="" src={photo.thumbnail || photo.url} />
        : <Images size={18} />}
      <span>
        <strong>{restoring ? 'Restoring photos…' : photo?.address || (photo ? 'Selected media' : label)}</strong>
      </span>
      <ChevronDown size={14} />
    </button>
  );
}

type DeskHeaderProps = {
  title: string;
  onCreate: () => void;
  createLabel: string;
  onSearch: () => void;
  onProjects?: () => void;
  disabled?: boolean;
  switcher?: ReactNode;
  property?: ReactNode;
  overlay?: boolean;
};

export function DeskHeader({
  title, onCreate, createLabel, onSearch, onProjects, disabled, switcher, overlay, property,
}: DeskHeaderProps) {
  const mobile = useIsMobile();
  const preview = useStudioPreview();
  const { openMedia, selection, restoring } = useStudioMedia();
  const count = selection.length;
  const media = (
    <button type="button" className={s.media} aria-label="Choose media" title="Choose media"
      onClick={() => openMedia()} disabled={restoring}>
      <Images size={mobile ? 16 : 18} />
      {mobile && (count ? count === 1 ? '1 photo' : count + ' photos' : 'Media')}
    </button>
  );
  return (
    <header className={s.bar} data-switcher={switcher ? 'true' : undefined} data-overlay={overlay || undefined}>
      <div className={s.top}>
        {mobile && <DashboardReturn />}
        <h1 className={switcher && mobile ? 'sr-only' : undefined}>{title}</h1>
        {switcher && !mobile && <div className={s.switcher}>{switcher}</div>}
        {!mobile && (property ?? <DeskShoot />)}
        {preview && switcher && mobile && <div className={s.switcher}>{switcher}</div>}
        <button type="button" aria-label="Search designs" title="Search designs" onClick={onSearch}>
          <Search size={18} />
        </button>
        {!preview && switcher && mobile && <div className={s.switcher}>{switcher}</div>}
        {!preview && (mobile ? onProjects && !switcher ? (
          <button type="button" aria-label="Open projects" onClick={onProjects}><FolderOpen size={18} /></button>
        ) : (
          <Link to="/marketing-studio/social/calendar" aria-label="Open calendar"><CalendarDays size={18} /></Link>
        ) : onProjects ? (
          <button type="button" className={s.projects} onClick={onProjects}><FolderOpen size={16} />{switcher ? 'My designs' : 'Projects'}</button>
        ) : media)}
        {!preview && <button type="button" className={s.create} onClick={onCreate} disabled={disabled} aria-label={createLabel}>
          <Plus size={mobile ? 18 : 16} />
          {!mobile && createLabel}
        </button>}
      </div>
      {!preview && mobile && !overlay && <div className={s.shootRow}>{property ?? <DeskShoot />}{media}</div>}
    </header>
  );
}
