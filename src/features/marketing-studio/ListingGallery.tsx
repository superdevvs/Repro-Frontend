import { lazy, Suspense, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ChevronLeft, Images, Search } from 'lucide-react';
import { useAuth } from '@/components/auth/AuthProvider';
import { Button } from '@/components/ui/button';
import { useShootFiles } from '@/hooks/useShootFiles';
import { getMediaImageUrl } from '@/components/shoots/tabs/media/mediaPreviewUtils';
import { studio, type Listing } from './social/studioApi';
import { MediaThumb } from './social/StudioParts';

const Viewer = lazy(() => import('@/components/shoots/tabs/media/MediaViewer').then(m => ({ default: m.MediaViewer })));

export function ListingGallery({ scope }: { scope: string }) {
  const [params, setParams] = useSearchParams();
  const id = params.get('listing');
  const holiday = params.get('preset') === 'holiday';
  const motion = params.get('output') === 'video';
  const [page, setPage] = useState(1);
  const [q, setQuery] = useState('');
  const choose = (value?: string) => setParams(previous => {
    const next = new URLSearchParams(previous);
    if (value) next.set('listing', value);
    else next.delete('listing');
    next.set('tab', 'listing');
    next.delete('file');
    return next;
  });
  const list = useQuery({
    queryKey: ['marketing', scope, 'listings', q, page],
    queryFn: ({ signal }) => studio.listings(q, page, signal),
    enabled: !id, gcTime: 0, retry: false,
  });
  const selected = useQuery({
    queryKey: ['social', scope, 'selected', id],
    queryFn: () => studio.listing(id!),
    enabled: !!id, gcTime: 0, retry: false,
  });
  const result = id ? selected : list;
  return (
    <section aria-label="Listing photos" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          {id && <button className="mb-2 flex items-center gap-1 py-1 text-sm text-muted-foreground" onClick={() => choose()}><ChevronLeft size={16} />All listings</button>}
          <h1 className="break-words text-2xl font-semibold tracking-tight">{id ? (!selected.isError && selected.data?.address) || 'Listing photos' : 'Choose a listing'}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{holiday
            ? 'Christmas weather · ' + (motion ? 'Photo + 5-second video' : 'Photo') + ' · ' + (id ? 'Choose an exterior photo.' : 'Choose a delivered property.')
            : id ? 'Select a photo to open AI edits and review variations.' : 'Browse delivered properties to edit a photo.'}</p>
        </div>
        {!id && <label className="flex w-full items-center gap-2 rounded-xl border bg-card px-3 py-2 focus-within:ring-2 focus-within:ring-ring sm:w-72">
          <Search size={16} aria-hidden />
          <input className="w-full bg-transparent text-sm outline-none" type="search" placeholder="Street, city or ZIP" aria-label="Find listing" maxLength={120} value={q}
            onChange={e => { setQuery(e.target.value); setPage(1); }} />
        </label>}
      </div>
      {result.isPending && <p role="status">Loading listings…</p>}
      {result.isError && <div role="alert">This listing information is unavailable. <Button variant="outline" onClick={() => void result.refetch()}>Retry</Button></div>}
      {!result.isError && id && selected.data && <ListingPhotos key={id} listing={selected.data}
        initialFile={params.get('file') || undefined} preset={holiday ? motion ? 'holiday-video' : 'holiday-image' : undefined} />}
      {!result.isError && !id && list.data && <>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {list.data.listings.map(property => (
            <button key={property.id} onClick={() => choose(property.id)}
              className="group overflow-hidden rounded-2xl border bg-card text-left transition-shadow hover:shadow-md">
              <span className="block aspect-[16/9] overflow-hidden bg-muted [&_img]:h-full [&_img]:w-full [&_img]:object-cover">
                {property.assets.some(asset => asset.id === property.coverId && asset.mime.startsWith('image/'))
                  ? <MediaThumb id={property.coverId} /> : <Images className="m-auto h-full text-muted-foreground" />}
              </span>
              <span className="block p-4">
                <span className="block truncate text-sm font-semibold">{property.address}</span>
                <span className="mt-1 block truncate text-xs text-muted-foreground">{[property.city, property.state].filter(Boolean).join(', ')} · {property.assets.filter(asset => asset.mime.startsWith('image/')).length} photos</span>
              </span>
            </button>
          ))}
        </div>
        {!list.data.listings.length && <p>{q ? 'No matching listings on this page.' : 'No delivered listings on this page.'}</p>}
        {(page > 1 || list.data.hasMore) && <div className="flex items-center justify-end gap-3">
          <Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}><ArrowLeft size={15} />Previous</Button>
          <span className="text-sm">{page}</span>
          <Button variant="outline" disabled={!list.data.hasMore} onClick={() => setPage(page + 1)}>Next<ArrowRight size={15} /></Button>
        </div>}
      </>}
    </section>
  );
}

function ListingPhotos({ listing, initialFile, preset }: {
  listing: Listing; initialFile?: string; preset?: 'holiday-image' | 'holiday-video';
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
  const index = photos.findIndex(file => file.id === activeId);
  if (!photos.length) return <p>No editable photos are available for this listing.</p>;
  return <>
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
