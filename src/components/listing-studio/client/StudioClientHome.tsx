import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ChevronDown, ImagePlus, Loader2, Sparkles, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { listingStudioClient } from '@/services/listingStudioClientService';
import { useStudioOrderBalanceRefresh } from '@/hooks/useStudioOrderBalanceRefresh';
import type { StudioCatalog, StudioService } from '@/types/listingStudioClient';
import { StudioOrderCard } from './StudioOrderCard';
import { StudioGenerationBalance } from './StudioGenerationBalance';
import { studioOrderActive, studioLabels, studioMoney, studioPresetImages } from './studioPresentation';
import { holidayWindowLabel } from '@/lib/studioHoliday';


export function StudioClientHome({ accountId, name, catalog, onFile, onHistory, onOrder, readOnly = false, generations }: {
  generations?: number;
  accountId: string; name: string; catalog: StudioCatalog; onFile: (file: File, service: StudioService) => void;
  onHistory: () => void; onOrder: (id: string) => void; readOnly?: boolean;
}) {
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
  return <div className="space-y-4 lg:space-y-8">
    <h1 className="text-center text-lg font-normal leading-6 tracking-tight lg:pb-1 lg:text-[28px] lg:leading-7">Hey {name}! what are we editing today?</h1>
    <StudioGenerationBalance remaining={generations} readOnly={readOnly} />
    {!readOnly && <input ref={input} type="file" className="sr-only" aria-label="Upload your listing photo" accept={catalog.uploadConstraints.mimeTypes.join(',')} onChange={event => {
      const file = event.target.files?.[0]; event.target.value = ''; if (!file) return;
      if (!file.size || !catalog.uploadConstraints.mimeTypes.includes(file.type) || file.size > catalog.uploadConstraints.maxFileBytes) { setError('Choose one JPEG, PNG or WebP photo up to 10 MiB.'); return; }
      setError(''); onFile(file, service);
    }} />}
    <section className="rounded-[26px] border bg-card/80 p-4 lg:p-6" aria-label="Start a photo edit" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (readOnly) return; const file = event.dataTransfer.files[0]; if (!file || event.dataTransfer.files.length !== 1 || !file.size || !catalog.uploadConstraints.mimeTypes.includes(file.type) || file.size > catalog.uploadConstraints.maxFileBytes) { setError('Choose one JPEG, PNG or WebP photo up to 10 MiB.'); return; } setError(''); onFile(file, service); }}>
      <button type="button" className="mb-3 block w-full rounded-xl pb-1 text-left lg:mb-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" disabled={readOnly} onClick={() => choose()}><span className="block text-base text-muted-foreground lg:text-xl">Upload a photo, then choose the edit for your listing…</span><span className="mt-1 block text-[11px] leading-4 text-muted-foreground lg:mt-3 lg:leading-5">JPEG, PNG or WebP · Up to 10 MiB · One photo per edit</span></button>
      <div className="flex items-center gap-2 sm:gap-3"><Button variant="outline" className="h-14 justify-between gap-5 rounded-xl bg-muted/35 px-2 sm:px-3" disabled={readOnly} onClick={() => choose()}><span className="text-left"><span className="block text-sm">Upload photo</span><span className="mt-1 block text-[10px] font-normal text-muted-foreground">From your device</span></span><ChevronDown className="hidden sm:block" size={14} /></Button>
        <Select value={service} onValueChange={value => setService(value as StudioService)}><SelectTrigger className="h-14 min-w-0 gap-1 rounded-xl bg-muted/35 px-1.5 sm:w-auto sm:min-w-52 sm:gap-2 sm:px-3" aria-label="Editing preset"><Sparkles className="hidden h-8 w-8 shrink-0 rounded-lg bg-primary/10 p-2 text-primary sm:block" /><span className="text-left text-xs max-sm:!line-clamp-2 sm:truncate sm:text-sm"><SelectValue /></span></SelectTrigger><SelectContent>{services.map(item => <SelectItem key={item.id} value={item.id}>{studioLabels[item.id]}</SelectItem>)}</SelectContent></Select>
        <Button variant="ghost" className="hidden gap-2 sm:inline-flex" disabled={readOnly} onClick={() => choose()}><ImagePlus size={18} />Media</Button><Button className="ml-auto h-12 w-12 shrink-0 rounded-full" size="icon" aria-label="Choose a photo to continue" disabled={readOnly} onClick={() => choose()}><ArrowRight size={21} /></Button></div>
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
    </section>
    <section aria-label="Available photo edits"><div className="mb-3 flex flex-wrap items-center justify-between gap-2 lg:mb-4 lg:gap-3"><h2 className="text-xl font-medium">Create for your listing</h2><div className="flex gap-1" aria-label="Preset order">{['All edits', 'Most used', 'Recent'].map(value => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} className={`rounded-full px-3 py-2 text-[11px] max-md:!text-xs ${filter === value ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>{value}</button>)}</div></div>
      <div className={`grid grid-cols-2 gap-3 xl:gap-5 ${presets.length === 5 ? 'lg:grid-cols-3 xl:grid-cols-5' : 'lg:grid-cols-4'}`}>
        {presets.map(item => {
          const seasonal = item.id === 'holiday';
          return <button key={item.id} type="button" aria-pressed={readOnly ? service === item.id : undefined}
            disabled={!item.aiAvailable} onClick={() => choose(item.id)}
            className={`group relative overflow-hidden rounded-2xl border border-border/50 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:ring-2 aria-pressed:ring-primary disabled:opacity-50 ${seasonal && filter === 'All edits' ? 'col-span-2 aspect-[2.8] lg:aspect-[3.16] xl:col-span-1 xl:aspect-[1.54]' : 'aspect-[1.54]'}`}>
            <img src={studioPresetImages[item.id]} alt="" className="h-full w-full object-cover" />
            <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent" />
            {seasonal && item.aiAvailable
              ? <span className="absolute left-2 top-2 rounded-md bg-emerald-900 px-2 py-1 text-[10px] font-medium text-white">{holidayWindowLabel(item.availableUntil)}</span>
              : <span className="absolute left-2 top-2 rounded-md bg-black/80 px-2 py-1 text-[10px] text-white">{item.aiAvailable ? `${studioMoney(item.aiPriceCents)} / photo` : 'Unavailable'}</span>}
            <h3 className="absolute bottom-2 left-3 right-2 text-sm font-medium leading-tight text-white">
              {studioLabels[item.id]}
              {seasonal && <span className="mt-0.5 block text-[11px]">{studioMoney(item.aiPriceCents)} / photo</span>}
            </h3>
          </button>;
        })}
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
