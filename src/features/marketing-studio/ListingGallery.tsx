import { lazy, Suspense, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Bookmark, ChevronLeft, Clapperboard, Images, Search } from 'lucide-react';
import { useAuth } from '@/components/auth/AuthProvider';
import { Button } from '@/components/ui/button';
import { useShootFiles } from '@/hooks/useShootFiles';
import { getMediaImageUrl } from '@/components/shoots/tabs/media/mediaPreviewUtils';
import { editLabels, type EditTool } from '@/services/lightboxAiEdits';
import { studio, type Listing } from './social/studioApi';
import { useStudioMedia, type StudioMediaItem } from './media';
import { ListingComparison } from './ListingComparison';
import s from './Listing.module.css';

const Viewer = lazy(() => import('@/components/shoots/tabs/media/MediaViewer').then(m => ({ default: m.MediaViewer })));

const photosByTool: Record<EditTool, string> = {
  twilight: '/studio-assets/listing-studio/twilight.png',
  'virtual-staging': '/studio-assets/listing-studio/staging-bedroom-v2.webp',
  declutter: '/studio-assets/listing-studio/declutter-kitchen-v2.webp',
  'green-grass': '/studio-assets/listing-studio/grass-farmhouse-v2.webp',
  'sky-replacement': '/studio-assets/selected-shoot.webp',
  'golden-hour': '/images/lightbox-edits/golden-hour-exterior.webp',
  'extend-vertically': '/studio-assets/workflow-reel-generator.webp',
  holiday: '/images/lightbox-edits/holiday.webp',
};

const ideas: { key: EditTool; category: string; description: string }[] = [
  { key: 'twilight', category: 'Exterior', description: 'Bring out the windows and turn daylight into dusk.' },
  { key: 'virtual-staging', category: 'Interior', description: 'Furnish an empty room in a style you choose.' },
  { key: 'declutter', category: 'Interior', description: 'Remove distracting items from a room.' },
  { key: 'green-grass', category: 'Exterior', description: 'Refresh a dry lawn within its existing borders.' },
  { key: 'sky-replacement', category: 'Exterior', description: 'Replace an overcast sky with a clear one.' },
  { key: 'golden-hour', category: 'Lighting', description: 'Warm up a scene with soft late afternoon light.' },
  { key: 'extend-vertically', category: 'Framing', description: 'Extend a landscape photo for a portrait layout.' },
];

type Preset = EditTool | 'holiday-image' | 'holiday-video';

function bookmarks(key: string): EditTool[] {
  try {
    const list = JSON.parse(localStorage.getItem(key) || '[]');
    return ideas.filter(idea => Array.isArray(list) && list.includes(idea.key)).map(idea => idea.key);
  } catch { return []; }
}

export function ListingGallery({ scope }: { scope: string }) {
  const [params, setParams] = useSearchParams();
  const id = params.get('listing');
  const holiday = params.get('preset') === 'holiday';
  const motion = params.get('output') === 'video';
  const { user } = useAuth();
  const { selection, openMedia, restoring } = useStudioMedia();
  const photos = selection.filter(item => item.listingId && item.fileId);
  const current = photos[0];
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const key = 'listing-ideas:' + scope + ':' + user?.role;
  const [saved, setSaved] = useState(() => bookmarks(key));
  const [temporary, setTemporary] = useState(false);
  const [hero, setHero] = useState<EditTool>('twilight');
  const requested = params.get('preset');
  const preset: Preset | undefined = holiday ? motion ? 'holiday-video' : 'holiday-image' : ideas.find(i => i.key === requested)?.key;
  const choose = (photo?: StudioMediaItem, tool?: Preset) => setParams(previous => {
    const next = new URLSearchParams(previous);
    next.set('tab', 'listing');
    if (photo?.listingId) next.set('listing', photo.listingId); else next.delete('listing');
    if (photo?.fileId) next.set('file', String(photo.fileId)); else next.delete('file');
    if (tool) next.set('preset', tool.startsWith('holiday') ? 'holiday' : tool);
    else next.delete('preset');
    if (tool === 'holiday-video') next.set('output', 'video'); else next.delete('output');
    return next;
  });
  const launch = (tool?: Preset, replace = false) => {
    if (current && !replace) { choose(current, tool); return; }
    openMedia({ max: 1, shootsOnly: true, onApply: items => choose(items[0], tool) });
  };
  const selected = useQuery({
    queryKey: ['marketing', scope, user?.role, 'released-listing', id],
    queryFn: () => studio.listing(id!),
    enabled: !!id, gcTime: 0, retry: false,
  });
  const toggleSaved = (tool: EditTool) => {
    const next = saved.includes(tool) ? saved.filter(v => v !== tool) : [...saved, tool];
    setSaved(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { setTemporary(true); }
  };
  const visible = ideas.filter(idea => (category === 'All' || category === idea.category || (category === 'Saved' && saved.includes(idea.key))) &&
    search.trim().toLowerCase().split(/\s+/).every(word => [editLabels[idea.key], idea.description, idea.category].join(' ').toLowerCase().includes(word)));

  return <section aria-label="Listing photos" className={s.listing}>
    {id ? <>
      <div className={s.row}>
        <div>
          <button className={s.link} onClick={() => choose()}><ChevronLeft size={16} />All ideas</button>
          <h1>{!selected.isError && selected.data?.address || 'Listing photos'}</h1>
          <p>{preset ? 'Choose a photo to review this edit. Available tools depend on the photo.' : 'Choose a photo to review available edits and variations.'}</p>
        </div>
        <Button variant="outline" onClick={() => launch(preset, true)}><Images size={16} />Change photo</Button>
      </div>
      {selected.isPending && <p role="status">Loading listing…</p>}
      {selected.isError && <div role="alert">This listing is unavailable. <Button variant="outline" onClick={() => void selected.refetch()}>Retry</Button></div>}
      {!selected.isError && selected.data && <ListingPhotos key={id + params.get('file') + preset} listing={selected.data}
        initialFile={params.get('file') || undefined} preset={preset} />}
    </> : <>
      <div className={s.row}>
        <h1>Edit listing photos</h1>
        <Link className={s.link} to={'/marketing-studio/social?format=vertical-videos' + (current?.listingId ? '&listing=' + encodeURIComponent(current.listingId) : '')}>
          <Clapperboard size={16} />Vertical videos<ArrowRight size={15} />
        </Link>
      </div>
      <div className={s.launch}>
        <div className={s.composer}>
          <h2>{holiday ? 'Christmas weather' : 'Start with a listing photo'}</h2>
          <p>{holiday ? (motion ? 'Choose an exterior to review the photo and video settings.' : 'Choose an exterior to review the holiday settings.') :
            'Choose a released photo and review the available AI edits before generating.'}</p>
          <div className={s.actions}>
            <Button variant="outline" disabled={restoring} onClick={() => openMedia({ max: 1, shootsOnly: true })}>
              {current ? <img src={current.thumbnail} alt="" /> : <Images size={16} />}
              <span>{restoring ? 'Restoring photos…' : current?.address || 'Select shoot'}</span>
            </Button>
            {!holiday && <select aria-label="Photo edit" value={hero} onChange={e => setHero(e.target.value as EditTool)}>
              {ideas.map(i => <option value={i.key} key={i.key}>{editLabels[i.key]}</option>)}
            </select>}
            <Button className={s.primary} disabled={restoring} onClick={() => launch(holiday ? preset : hero)}>
              Continue<ArrowRight size={16} />
            </Button>
          </div>
        </div>
        {!holiday && hero === 'twilight' ? <ListingComparison /> : <button className={s.feature} onClick={() => launch(holiday ? preset : hero)} aria-label="Review this edit">
          <img src={photosByTool[holiday ? 'holiday' : hero]} alt="" />
          <span>{holiday ? 'Christmas weather' : editLabels[hero]} · Example</span>
        </button>}
      </div>
      <div className={s.row}>
        <h2>Photo ideas</h2>
        <label className={s.search}><Search size={17} />
          <input aria-label="Search photo ideas" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search ideas" /></label>
      </div>
      <div className={s.filters} role="group" aria-label="Photo idea category">
        {['All', 'Interior', 'Exterior', 'Lighting', 'Framing', 'Saved'].map(value =>
          <button key={value} aria-pressed={value === category} onClick={() => setCategory(value)}>{value}</button>)}
      </div>
      {temporary && <p role="status">Bookmarks will last for this visit only.</p>}
      {visible.length > 0 ? <div className={s.grid}>
        {visible.map(idea => <article className={s.idea} key={idea.key}>
          <button className={s.card} onClick={() => launch(idea.key)}>
            <img src={photosByTool[idea.key]} alt="" loading="lazy" />
            <strong>{editLabels[idea.key]}</strong><span>{idea.description}</span>
          </button>
          <button className={s.save} aria-pressed={saved.includes(idea.key)} aria-label={'Bookmark ' + editLabels[idea.key]} onClick={() => toggleSaved(idea.key)}>
            <Bookmark size={17} fill={saved.includes(idea.key) ? 'currentColor' : 'none'} /></button>
        </article>)}
      </div> : <p>{category === 'Saved' && !saved.length ? 'Bookmark an idea to find it here.' : 'No matching ideas.'}
        <Button variant="link" onClick={() => { setSearch(''); setCategory('All'); }}>Browse all</Button></p>}
    </>}
  </section>;
}

function ListingPhotos({ listing, initialFile, preset }: {
  listing: Listing; initialFile?: string; preset?: Preset;
}) {
  const { role } = useAuth();
  const [activeId, setActive] = useState<string | undefined>(initialFile);
  const files = useShootFiles(listing.shootId, 'edited');
  if (!listing.shootId || files.isError) return <p role="alert">Could not load these photos. <Button variant="outline" onClick={() => void files.refetch()}>Retry</Button></p>;
  if (!files.data) return <p role="status">Loading photos…</p>;
  // Intersect the released listing with current file permissions. Never mix hidden or watermarked files into the editor.
  const approved = new Set(listing.assets.filter(a => a.fileId && a.mime.startsWith('image/')).map(a => String(a.fileId)));
  const photos = files.data.filter(file => approved.has(String(file.id)) && !file.is_hidden && !file.is_client_hidden &&
    !file.uses_watermark && !file.reference_only && file.can_interact !== false &&
    !['floorplan', 'iguide', 'reference', 'extra', 'additional'].includes(file.media_type?.toLowerCase() ?? '') &&
    getMediaImageUrl(file, 'grid')).map(file => ({ ...file, shoot_id: listing.shootId }));
  const index = photos.findIndex(file => String(file.id) === activeId);
  if (!photos.length) return <p>No editable photos are available for this listing.</p>;
  return <>
    {activeId && index < 0 && <p role="alert">This photo is unavailable. Choose another released photo.</p>}
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
      {photos.map(file => <button key={file.id} className="group relative aspect-[3/2] overflow-hidden rounded-xl border bg-muted"
        aria-label={'Edit ' + file.filename} onClick={() => setActive(file.id)}>
        <img loading="lazy" className="h-full w-full object-cover transition-transform motion-safe:group-hover:scale-105" src={getMediaImageUrl(file, 'grid')} alt="" />
        <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/75 to-transparent px-3 pb-2 pt-6 text-left text-xs text-white">{file.filename}</span>
      </button>)}
    </div>
    {index >= 0 && <Suspense fallback={<p role="status">Opening photo…</p>}>
      <Viewer isOpen openAiEdits={preset || true} sourceTab="edited" files={photos} currentIndex={index} isClient={role === 'client'}
        onClose={() => setActive(undefined)} onIndexChange={i => setActive(photos[i]?.id)}
        getImageUrl={getMediaImageUrl} onShootUpdate={() => void files.refetch()} />
    </Suspense>}
  </>;
}
