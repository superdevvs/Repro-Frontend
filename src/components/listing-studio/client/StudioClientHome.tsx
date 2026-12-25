import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Images, Loader2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useStudioMedia, type StudioMediaItem } from '@/features/marketing-studio/media';
import { useIsMobile } from '@/hooks/use-mobile';
import { MobileListing } from '@/features/marketing-studio/MobileListing';
import { ListingComparison } from '@/features/marketing-studio/ListingComparison';
import s from '@/features/marketing-studio/Listing.module.css';
import { listingStudioClient } from '@/services/listingStudioClientService';
import { useStudioOrderBalanceRefresh } from '@/hooks/useStudioOrderBalanceRefresh';
import type { StudioCatalog, StudioService } from '@/types/listingStudioClient';
import { StudioOrderCard } from './StudioOrderCard';
import { StudioGenerationBalance } from './StudioGenerationBalance';
import { studioOrderActive, studioLabels, studioMoney, studioPresetImages } from './studioPresentation';
import { holidayWindowLabel } from '@/lib/studioHoliday';


export function StudioClientHome({ accountId, catalog, onListing, onFile, onHistory, onOrder, readOnly = false, generations }: {
  generations?: number;
  onListing?: (photo: StudioMediaItem, preset: StudioService) => void;
  accountId: string; name: string; catalog: StudioCatalog; onFile: (file: File, service: StudioService) => void;
  onHistory: () => void; onOrder: (id: string) => void; readOnly?: boolean;
}) {
  const mobile = useIsMobile();
  const [service, setService] = useState<StudioService>('staging'); const input = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState('All edits'); const [error, setError] = useState('');
  const orders = useQuery({ queryKey: ['studio-client', accountId, 'orders', 1], queryFn: () => listingStudioClient.orders(1), refetchInterval: query => query.state.data?.orders.some(studioOrderActive) ? 10000 : false });
  useStudioOrderBalanceRefresh(accountId, orders.data?.orders);
  const services = catalog.services.filter(item => Object.hasOwn(studioPresetImages, item.id));
  const choose = (chosen = service) => { setService(chosen); if (!readOnly) input.current?.click(); };
  const recentIndex = (id: StudioService) => { const index = orders.data?.orders.findIndex(order => order.service === id) ?? -1; return index < 0 ? Number.MAX_SAFE_INTEGER : index; };
  const presets = [...services].sort((a, b) => filter === 'Most used'
    ? (orders.data?.orders.filter(o => o.service === b.id).length ?? 0) - (orders.data?.orders.filter(o => o.service === a.id).length ?? 0)
    : filter === 'Recent' ? recentIndex(a.id) - recentIndex(b.id) : Number(b.id === 'holiday') - Number(a.id === 'holiday'));
  const { openMedia, selection, restoring } = useStudioMedia();
  const current = selection.find(item => item.file || (item.listingId && item.fileId));
  const apply = (file?: File, preset = service) => {
    if (readOnly || !file) return;
    if (!file.size || !catalog.uploadConstraints.mimeTypes.includes(file.type) || file.size > catalog.uploadConstraints.maxFileBytes) {
      setError('Choose one JPEG, PNG or WebP photo up to 10 MiB.');
      return;
    }
    setError(''); onFile(file, preset);
  };
  const review = (photo?: StudioMediaItem, preset = service) => {
    if (readOnly) return;
    if (photo?.file) apply(photo.file, preset);
    else if (photo?.listingId && onListing) onListing(photo, preset);
    else choose(preset);
  };
  const browse = () => {
    if (!readOnly && onListing) openMedia({ max: 1, onApply: ([photo]) => review(photo) });
  };
  if (mobile && !readOnly && onListing) return <MobileListing onReview={review}>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <StudioGenerationBalance remaining={generations} readOnly={readOnly} />
  </MobileListing>;
  return <div className={s.listing}>
    <div className={s.row}>
      <h1>Edit listing photos</h1>
      <StudioGenerationBalance remaining={generations} readOnly={readOnly} />
    </div>
    {!readOnly && <input ref={input} type="file" className="sr-only" aria-label="Upload your listing photo" accept={catalog.uploadConstraints.mimeTypes.join(',')} onChange={event => {
      const file = event.target.files?.[0]; event.target.value = ''; apply(file);
    }} />}
    <section className={s.launch} aria-label="Start a photo edit" onDragOver={event => event.preventDefault()} onDrop={event => {
      event.preventDefault();
      if (readOnly) return;
      if (event.dataTransfer.files.length !== 1) { setError('Choose one photo at a time.'); return; }
      apply(event.dataTransfer.files[0]);
    }}>
      <div className={s.composer}>
        <h2>{current ? current.address || 'Your upload' : 'Start with a photo'}</h2>
        <p>{current ? current.name : 'Choose a photo from your delivered shoots or drop a JPEG, PNG or WebP here. Up to 10 MiB per upload.'}</p>
        <div className={s.actions}>
          {onListing && !readOnly && <Button variant="outline" disabled={restoring} onClick={browse}>
            {current ? <img src={current.thumbnail} alt="" /> : <Images size={16} />}
            {current ? 'Change photo' : 'My shoots'}
          </Button>}
          <Button variant="outline" disabled={readOnly} onClick={() => choose()}><Upload size={16} />Upload photo</Button>
          <select aria-label="Editing preset" value={service} onChange={e => setService(e.target.value as StudioService)}>
            {services.map(item => <option key={item.id} value={item.id} disabled={!item.aiAvailable}>{studioLabels[item.id]}</option>)}
          </select>
          <Button className={s.primary} disabled={readOnly || restoring || !services.some(item => item.id === service && item.aiAvailable)}
            onClick={() => review(current)}>Continue<ArrowRight size={16} /></Button>
        </div>
        {error && <p role="alert" className="text-destructive">{error}</p>}
      </div>
      {!current && service === 'twilight' ? <ListingComparison /> : <div className={s.feature}>
        <img src={current?.url || studioPresetImages[service]} alt="" />
        <span>{current ? 'Selected photo' : studioLabels[service] + ' · Example'}</span>
      </div>}
    </section>
    <section aria-label="Available photo edits">
      <div className={s.row}>
        <h2>Photo presets</h2>
        <div className={s.filters} role="group" aria-label="Preset order">
          {['All edits', 'Most used', 'Recent'].map(value => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{value}</button>)}
        </div>
      </div>
      <div className={s.grid + ' mt-4'}>
        {presets.map(item =>
          <button key={item.id} className={s.card} type="button" aria-pressed={service === item.id} disabled={!item.aiAvailable}
            onClick={() => { setService(item.id); review(current, item.id); }}>
            <img src={studioPresetImages[item.id]} alt="" />
            <strong>{studioLabels[item.id]}</strong>
            <span>{item.aiAvailable ? studioMoney(item.aiPriceCents) + ' / uploaded photo' : 'Unavailable'}
              {item.id === 'holiday' && item.aiAvailable && ' · ' + holidayWindowLabel(item.availableUntil)}</span>
          </button>)}
      </div>
    </section>
    <section aria-label="Recent edits"><div className="mb-4 flex items-center justify-between"><h2 className="text-xl font-medium">Recent</h2><Button variant="link" size="sm" onClick={onHistory}>View all<ArrowRight className="ml-2 h-3.5 w-3.5" /></Button></div>
      {orders.isPending && <p role="status" className="flex items-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />Loading your recent edits…</p>}
      {orders.isError && <div role="alert" className="rounded-2xl border p-5 text-sm">Your recent edits could not be loaded.<Button variant="link" onClick={() => void orders.refetch()}>Try again</Button></div>}
      {orders.data?.orders.length === 0 && (readOnly ? <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">No recent edits.</p> : <div className="rounded-2xl border border-dashed px-6 py-8 text-center"><Upload className="mx-auto mb-3 h-6 w-6 text-muted-foreground" /><h3 className="text-sm font-medium">Your next listing starts here</h3><p className="mt-2 text-sm text-muted-foreground">Choose a photo and an edit. Your work will be saved here.</p><Button variant="outline" className="mt-4" onClick={() => choose()}>Choose a photo</Button></div>)}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:gap-5">{orders.data?.orders.slice(0, 4).map(order => <StudioOrderCard key={order.id} accountId={accountId} order={order} onSelect={() => onOrder(order.id)} />)}</div>
    </section>
  </div>;
}
