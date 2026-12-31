import { lazy, Suspense, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, Images } from 'lucide-react';
import { useAuth } from '@/components/auth/AuthProvider';
import { PageLoader } from '@/components/layout/PageLoader';
import { Button } from '@/components/ui/button';
import { useShootFiles } from '@/hooks/useShootFiles';
import { getMediaImageUrl } from '@/components/shoots/tabs/media/mediaPreviewUtils';
import { ListingDesk, type ClientEdits } from './ListingDesk';
import { RepGenerationBalance } from './RepGenerationBalance';
import { listingIdeas, type ListingPreset } from './ListingIdeas';
import { studio, type Listing } from './social/studioApi';
import { useStudioMedia, type StudioMediaItem } from './media';
import s from './Listing.module.css';

const Viewer = lazy(() => import('@/components/shoots/tabs/media/MediaViewer').then(m => ({ default: m.MediaViewer })));

export function ListingGallery({ scope, client }: { scope: string; client?: ClientEdits }) {
  const [params, setParams] = useSearchParams();
  const { user, isImpersonating: readOnly } = useAuth();
  const id = readOnly ? null : params.get('listing');
  const { selection, openMedia, restoring, recovery, clearMedia } = useStudioMedia();
  const requested = readOnly ? null : params.get('preset');
  const preset: ListingPreset | undefined = requested === 'holiday'
    ? params.get('output') === 'video' ? 'holiday-video' : 'holiday-image'
    : listingIdeas.find(idea => idea.tool === requested)?.tool;
  const choose = (photo?: StudioMediaItem, tool?: ListingPreset) => setParams(previous => {
    const next = new URLSearchParams(previous);
    next.set('tab', 'listing');
    if (photo?.listingId) next.set('listing', photo.listingId); else next.delete('listing');
    if (photo?.fileId) next.set('file', String(photo.fileId)); else next.delete('file');
    if (tool) next.set('preset', tool.startsWith('holiday') ? 'holiday' : tool);
    else next.delete('preset');
    if (tool === 'holiday-video') next.set('output', 'video'); else next.delete('output');
    return next;
  });
  const launch = (replace = false) => {
    const current = selection.find(item => item.listingId && item.fileId);
    if (!replace && current && !recovery) { choose(current, preset); return; }
    openMedia({ max: 1, shootsOnly: true, onApply: ([item]) => {
      if (item?.fileId && item.listingId) choose(item, preset);
    } });
  };
  const selected = useQuery({
    queryKey: ['marketing', scope, user?.role, 'released-listing', id],
    queryFn: () => studio.listing(id!),
    enabled: !!id, gcTime: 0, retry: false,
  });
  if (!id && !preset) return <ListingDesk {...{ scope, client, choose, readOnly }} />;
  if (!id) return <section aria-label="Listing photos" className={s.listing}>
    <RepGenerationBalance />
    <div>
      <button className={s.link} onClick={() => choose()}><ChevronLeft size={16} />All ideas</button>
      <h1>{requested === 'holiday' ? 'Christmas weather' : listingIdeas.find(idea => idea.tool === preset)?.title}</h1>
      <p>{preset === 'holiday-video' ? 'Choose an exterior to review the photo and video settings.' :
        'Choose a released photo and review the available AI edits before generating.'}</p>
    </div>
    {recovery && <div role="alert">{recovery.message} <Button onClick={recovery.retry}>Retry</Button>
      <Button onClick={clearMedia}>Clear selection</Button></div>}
    <div className={s.actions}>
      <Button variant="outline" disabled={restoring} onClick={() => launch(true)}><Images size={16} />Select shoot</Button>
      <Button disabled={restoring} onClick={() => launch()}>Continue</Button>
    </div>
  </section>;

  return <section aria-label="Listing photos" className={s.listing}>
      <RepGenerationBalance />
      <div className={s.row}>
        <div>
          <button className={s.link} onClick={() => choose()}><ChevronLeft size={16} />All ideas</button>
          <h1>{!selected.isError && selected.data?.address || 'Listing photos'}</h1>
          <p>{preset ? 'Choose a photo to review this edit. Available tools depend on the photo.' : 'Choose a photo to review available edits and variations.'}</p>
        </div>
        <Button variant="outline" onClick={() => launch(true)}><Images size={16} />Change photo</Button>
      </div>
      {selected.isPending && <PageLoader label="Loading listing" />}
      {selected.isError && <div role="alert">This listing is unavailable. <Button variant="outline" onClick={() => void selected.refetch()}>Retry</Button></div>}
      {!selected.isError && selected.data && <ListingPhotos key={id + params.get('file') + preset} listing={selected.data}
        initialFile={params.get('file') || undefined} preset={preset} />}
  </section>;
}

function ListingPhotos({ listing, initialFile, preset }: {
  listing: Listing; initialFile?: string; preset?: ListingPreset;
}) {
  const { role, user } = useAuth();
  const queryClient = useQueryClient();
  const [activeId, setActive] = useState<string | undefined>(initialFile);
  const files = useShootFiles(listing.shootId, 'edited');
  if (!listing.shootId || files.isError) return <p role="alert">Could not load these photos. <Button variant="outline" onClick={() => void files.refetch()}>Retry</Button></p>;
  if (!files.data) return <PageLoader label="Loading photos" />;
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
    {index >= 0 && <Suspense fallback={<PageLoader label="Opening photo" />}>
      <Viewer isOpen openAiEdits={preset || true} sourceTab="edited" files={photos} currentIndex={index} isClient={role === 'client'}
        onClose={() => {
          setActive(undefined);
          void queryClient.invalidateQueries({ queryKey: ['studio-generation-credits', 'rep', String(user.id)] });
        }} onIndexChange={i => setActive(photos[i]?.id)}
        getImageUrl={getMediaImageUrl} onShootUpdate={() => void files.refetch()} />
    </Suspense>}
  </>;
}
