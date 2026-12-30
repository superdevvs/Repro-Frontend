import type { ReactNode } from 'react';
import { CalendarDays, ChevronDown, ChevronsUpDown, FolderOpen, Images, Plus, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/components/auth/AuthProvider';
import { useIsMobile } from '@/hooks/use-mobile';
import { isMarketingStaff } from '@/utils/listingStudio';
import { useStudioMedia } from './media';
import { useStudioPreview } from './StudioPreview';
import s from './StudioSwitcher.module.css';

export function DeskShoot({ inRail = false }: { inRail?: boolean }) {
  const { selection, openMedia, restoring } = useStudioMedia();
  const { user, role } = useAuth();
  const preview = useStudioPreview();
  if (preview) return null;
  const photo = selection[0];
  const label = isMarketingStaff(user?.role ?? role) ? 'Select shoot' : 'My shoots';
  const count = selection.length === 1 ? '1 photo' : selection.length + ' photos';
  return (
    <button type="button" className={inRail ? s.property : s.shootPill}
      onClick={() => openMedia()} disabled={restoring}>
      {!inRail && (photo
        ? <img alt="" src={photo.thumbnail || photo.url} />
        : <Images size={18} />)}
      <span>
        <strong>{restoring ? 'Restoring photos…' : photo?.address || (photo ? 'Selected media' : label)}</strong>
        {inRail && <small>{photo ? count : 'Choose photos'}</small>}
      </span>
      {inRail ? <ChevronsUpDown size={15} /> : <ChevronDown size={14} />}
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
  overlay?: boolean;
};

export function DeskHeader({
  title, onCreate, createLabel, onSearch, onProjects, disabled, switcher, overlay,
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
        {mobile && <Link to="/dashboard" aria-label="Back to dashboard"><img src="/REPRO-HQ-icon.png" alt="" /></Link>}
        <h1 className={switcher && mobile ? 'sr-only' : undefined}>{title}</h1>
        {switcher && !mobile && <><div className={s.switcher}>{switcher}</div><DeskShoot /></>}
        {preview && switcher && mobile && <div className={s.switcher}>{switcher}</div>}
        <button type="button" aria-label="Search designs" title="Search designs" onClick={onSearch}>
          <Search size={18} />
        </button>
        {!preview && switcher && mobile && <div className={s.switcher}>{switcher}</div>}
        {!preview && (mobile ? onProjects && !switcher ? (
          <button type="button" aria-label="Open projects" onClick={onProjects}><FolderOpen size={18} /></button>
        ) : (
          <Link to="/marketing-studio/social/calendar" aria-label="Open calendar"><CalendarDays size={18} /></Link>
        ) : switcher && onProjects ? (
          <button type="button" className={s.projects} onClick={onProjects}><FolderOpen size={16} />My designs</button>
        ) : media)}
        {!preview && <button type="button" className={s.create} onClick={onCreate} disabled={disabled} aria-label={createLabel}>
          <Plus size={mobile ? 18 : 16} />
          {!mobile && createLabel}
        </button>}
      </div>
      {!preview && mobile && !overlay && <div className={s.shootRow}><DeskShoot />{media}</div>}
    </header>
  );
}
