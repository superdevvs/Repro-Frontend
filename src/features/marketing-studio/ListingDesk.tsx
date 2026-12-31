import { useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bookmark, ChevronDown, Clapperboard, CreditCard, FileCheck2, FolderOpen, Images,
  Plus, Search, SlidersHorizontal, Snowflake, Upload, WandSparkles, X,
} from 'lucide-react';
import { buildShootStudioHref } from '@/components/studio/shootStudioDeepLink';
import { useAuth } from '@/components/auth/AuthProvider';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { LISTING_STUDIO_CLIENT_PATH as root, listingStudioManageHref } from '@/config/listingStudio';
import { usePermission } from '@/hooks/usePermission';
import { useMediaQuery } from '@/hooks/use-media-query';
import { useIsMobile } from '@/hooks/use-mobile';
import { studioRevisionsDashboardHref } from '@/utils/studioRevisionNavigation';
import { isMarketingRep, isMarketingStaff } from '@/utils/listingStudio';
import { studioGenerationLabel } from '@/components/listing-studio/client/studioPresentation';
import type { StudioCatalog, StudioService } from '@/types/listingStudioClient';
import { useStudioMedia, type StudioMediaItem } from './media';
import { ListingCard, ListingPreview } from './ListingReveal';
import { ListingDock } from './ListingDock';
import { DashboardReturn } from './DashboardReturn';
import { useSavedFilter } from './useSavedFilter';
import { RepGenerationBalance } from './RepGenerationBalance';
import { categories, listingIdeas, uploadServices, type Category, type ListingIdea, type ListingPreset } from './ListingIdeas';
import s from './ListingDesk.module.css';

export type ClientEdits = {
  catalog: StudioCatalog;
  credits?: number;
  upload(file: File, service: StudioService): void;
};

function bookmarks(key: string) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '[]');
    return listingIdeas.filter(idea => Array.isArray(saved) && saved.includes(idea.id)).map(idea => idea.id);
  } catch { return []; }
}

export function ListingDesk({ scope, choose, client, readOnly }: {
  scope: string; choose(photo: StudioMediaItem, tool?: ListingPreset): void; client?: ClientEdits; readOnly: boolean;
}) {
  const { user } = useAuth();
  const { can } = usePermission();
  const staff = isMarketingStaff(user?.role);
  const rep = isMarketingRep(user?.role);
  const editor = staff && can('ai-editing', 'view');
  const mobile = useIsMobile();
  const narrow = useMediaQuery('(max-width:639px)');
  const tablet = useMediaQuery('(max-width:1023px)');
  const count = narrow ? 2 : tablet ? 3 : 4;
  const { selection, openMedia, recovery, restoring, clearMedia } = useStudioMedia();
  const photo = selection[0];
  const blocked = readOnly || restoring || !!recovery;
  const key = 'listing-ideas:' + scope + ':' + user?.role;
  const navigate = useNavigate();
  const draftKey = key + ':draft';
  const [draft, setDraft] = useState(() => {
    if (readOnly) return '';
    try { return sessionStorage.getItem(draftKey) || ''; } catch { return ''; }
  });
  const write = (value: string) => {
    if (readOnly) return;
    setDraft(value);
    try { sessionStorage.setItem(draftKey, value); } catch { /* Keep the in-memory draft. */ }
  };
  const openEditor = (video = false) => {
    if (blocked || (!editor && !(rep && video))) return;
    const href = !rep && photo?.shootId && buildShootStudioHref({ shootId: photo.shootId, media: video ? 'videos' : 'images' });
    navigate(href || root + '?section=' + (video ? 'video' : 'image'), { state: {
      studioPrompt: draft.trim(),
      studioFileIds: selection.flatMap(item => item.shootId === photo?.shootId && item.fileId ? [item.fileId] : []),
    } });
  };
  const [saved, setSaved] = useState(() => readOnly ? [] : bookmarks(key));
  const [temporary, setTemporary] = useState(false);
  const { savedOnly, setSavedOnly } = useSavedFilter(readOnly);
  const [topic, setTopic] = useState<Category>('Explore');
  const category = savedOnly ? 'Saved' : topic;
  const [error, setError] = useState('');
  const [preview, show] = useState<ListingIdea>();
  const [searching, setSearching] = useState(false);
  const [search, setSearch] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const section = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (savedOnly) { setTopic('Explore'); setSearch(''); setSearching(false); }
  }, [savedOnly]);
  useLayoutEffect(() => {
    const main = section.current?.closest('main');
    if (main) main.scrollTop = 0;
  }, [category, search]);
  useLayoutEffect(() => { if (searching) input.current?.focus(); }, [searching]);
  const toggle = (id: string) => {
    if (readOnly) return;
    const next = saved.includes(id) ? saved.filter(item => item !== id) : [...saved, id];
    setSaved(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { setTemporary(true); }
  };
  const edit = (idea: ListingIdea) => {
    if (blocked) return;
    setError('');
    const service = uploadServices[idea.tool];
    const upload = service && client && client.catalog.services.some(item => item.id === service && item.aiAvailable);
    const review = (chosen: StudioMediaItem) => {
      if (chosen.file && client && upload && service) {
        const limit = client.catalog.uploadConstraints;
        if (!chosen.file.size || !limit.mimeTypes.includes(chosen.file.type) || chosen.file.size > limit.maxFileBytes) {
          setError('Choose one JPEG, PNG or WebP photo up to ' + Math.floor(limit.maxFileBytes / 1048576) + ' MiB.');
          return;
        }
        client.upload(chosen.file, service);
      } else if (chosen.fileId && chosen.listingId) {
        choose(chosen, idea.tool === 'holiday' ? 'holiday-image' : idea.tool);
      } else setError('Select a released listing photo for this edit.');
    };
    if (photo && ((photo.file && upload) || (photo.fileId && photo.listingId))) review(photo);
    else openMedia({ max: 1, shootsOnly: !upload, onApply: ([item]) => { if (item) review(item); } });
  };
  const filter = (value: Category) => {
    setSavedOnly(value === 'Saved');
    setTopic(value === 'Saved' ? 'Explore' : value);
    setSearch('');
    setSearching(false);
  };
  const words = search.toLowerCase().trim().split(/\s+/);
  const visible = listingIdeas.filter(idea =>
    (category === 'Explore' || category === idea.category || (category === 'Saved' && saved.includes(idea.id))) &&
    words.every(word => [idea.title, idea.cue, idea.category, idea.description].join(' ').toLowerCase().includes(word)));
  const columns = Array.from({ length: count }, (_, index) => visible.filter((_, i) => i % count === index));
  const videos = '/marketing-studio/social?format=vertical-videos' +
    (photo?.listingId ? '&listing=' + encodeURIComponent(photo.listingId) : '');
  const shoot = readOnly ? <span className="text-muted-foreground tabular-nums">
    {client?.credits != null ? studioGenerationLabel(client.credits) : 'Before & after'}
  </span> : <button className={s.shoot} disabled={restoring} onClick={() => openMedia({ shootsOnly: staff || rep })}>
    {photo ? <img src={photo.thumbnail || photo.url} alt="" /> : <Images size={16} />}
    <span>{restoring ? 'Restoring photos…' : photo?.address || (photo ? photo.name : staff || rep ? 'Select shoot' : 'My shoots')}</span>
    {selection.length > 1 && <small>{selection.length} selected</small>}
    <ChevronDown size={13} />
  </button>;
  const history = editor ? root + '?d=projects' : rep ? root + '?section=video&d=projects' : client ? root + '?tab=photos' : undefined;

  return <section ref={section} className={s.desk} aria-label="Listing photos">
    <header className={s.header}>
      {mobile && <DashboardReturn />}
      <h1>Listing Studio</h1>
      {!mobile && shoot}
      <button aria-label="Search ideas" title="Search ideas" aria-expanded={searching}
        onClick={() => { setSearching(!searching); setSearch(''); }}><Search size={18} /></button>
      {history && <Link to={history} aria-label="My edits" className={s.history}><FolderOpen size={17} />{!mobile && 'My edits'}</Link>}
      {readOnly ? <Link to={root + '?tab=billing'} className={s.history} aria-label="Credits & plans" title="Credits & plans">
        <CreditCard size={17} />{!mobile && 'Credits & plans'}
      </Link> : <DropdownMenu>
        <DropdownMenuTrigger className={s.create} aria-label="New edit"><Plus size={17} />{!mobile && 'New edit'}</DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-[66dvh] overflow-auto">
          <DropdownMenuItem disabled={restoring} onSelect={() => openMedia({
            max: 1, shootsOnly: true, onApply: ([item]) => { if (item?.listingId && item.fileId) choose(item); }
          })}><Images size={16} />Choose a listing photo</DropdownMenuItem>
          {client && <DropdownMenuItem asChild><Link to={root + '?tab=new'}><Upload size={16} />Upload or review a photo</Link></DropdownMenuItem>}
          {editor &&
            <DropdownMenuItem disabled={blocked} onSelect={() => openEditor()}><WandSparkles size={16} />Photo editor</DropdownMenuItem>
          }
          {(editor || rep) &&
            <DropdownMenuItem disabled={blocked} onSelect={() => openEditor(true)}><Clapperboard size={16} />Video editor</DropdownMenuItem>
          }
          <DropdownMenuItem asChild><Link to={videos}><Clapperboard size={16} />Verticals</Link></DropdownMenuItem>
          <DropdownMenuItem onSelect={() => filter('Seasonal')}><Snowflake size={16} />Seasonal ideas</DropdownMenuItem>
          <DropdownMenuItem asChild><Link to={staff || rep ? listingStudioManageHref() : root + '?tab=billing'}><CreditCard size={16} />
            {staff || rep ? 'Plans & accounts' : 'Credits & plans'}{client?.credits ? ' · ' + studioGenerationLabel(client.credits) : ''}</Link></DropdownMenuItem>
          {staff && can('dashboard','view') && <DropdownMenuItem asChild><Link to={studioRevisionsDashboardHref('')}>
            <FileCheck2 size={16} />Studio revisions</Link></DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>}
    </header>
    {mobile && <div className={s.tools}>
      {shoot}
      <label className={s.filter}><SlidersHorizontal size={16} />{category === 'Saved' ? 'Explore' : category}<ChevronDown size={13} />
        <select value={category} aria-label="Photo idea category" onChange={event => filter(event.target.value as Category)}>
          {[...categories, 'Seasonal'].filter(item => !readOnly || item !== 'Saved').map(item => <option key={item}>{item}</option>)}
        </select>
      </label>
      {!readOnly && <button aria-label="Saved" aria-pressed={category === 'Saved'} onClick={() => filter(category === 'Saved' ? 'Explore' : 'Saved')}>
        <Bookmark size={17} fill={category === 'Saved' ? 'currentColor' : 'none'} />
      </button>}
    </div>}
    <RepGenerationBalance />
    <label className={s.search} hidden={!searching && !search}>
      <Search size={16} />
      <input ref={input} aria-label="Search photo ideas" type="search" value={search} onChange={event => setSearch(event.target.value)}
        onKeyDown={event => { if (event.key === 'Escape') filter(category); }} placeholder="Search ideas" />
      <button aria-label="Close search" onClick={() => filter(category)}><X size={16} /></button>
    </label>
    {temporary && <p role="status">Bookmarks will last for this visit only.</p>}
    {!readOnly && recovery && <div className={s.notice}>
      <p role="alert">{recovery.message}</p>
      <button onClick={recovery.retry}>Try again</button>
      <button onClick={() => openMedia()}>Review photos</button>
      {!selection.length && <button onClick={clearMedia}>Continue without photos</button>}
    </div>}
    {error && <p role="alert">{error}</p>}
    {visible.length > 0 ? <div className={s.grid} style={{ gridTemplateColumns: 'repeat(' + count + ', minmax(0, 1fr))' }}>
      {columns.map((items, i) => <div className={s.column} key={i}>{items.map(idea =>
        <ListingCard key={idea.id} idea={idea} saved={saved.includes(idea.id)} save={readOnly ? undefined : () => toggle(idea.id)}
          open={() => show(idea)} edit={readOnly ? undefined : () => edit(idea)} blocked={blocked} />)}</div>)}
    </div> : <div className={s.notice}>
      {category === 'Saved' && !saved.length ? 'Bookmark an idea to find it here.' : 'No matching ideas.'}
      <button onClick={() => filter('Explore')}>Browse all</button>
    </div>}
    {preview && <ListingPreview idea={preview} ideas={visible} show={show} blocked={blocked}
      edit={readOnly ? undefined : () => { show(undefined); edit(preview); }} />}
    <ListingDock {...{ draft, write, openEditor, editor, blocked, readOnly, category, filter, edit }} />
  </section>;
}
