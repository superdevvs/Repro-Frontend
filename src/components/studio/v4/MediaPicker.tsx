import { EmptyState } from '@/components/ui/empty-state';
import { StudioImage } from './StudioImage';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCheck, ChevronRight, FolderOpen, Search, UploadCloud, X } from 'lucide-react';
import { InlineSpinner as Loader2 } from '@/components/ui/inline-spinner';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { type SourceMedia, type StudioShootRef } from '@/services/studioService';
import { sourceMedia, studioError, workspaceSources as studioService } from '@/services/studioWorkspaceService';
import { buildPickerTiles, usePickerSources, type SourceTab } from './usePickerSources';
import { DEFAULT_REEL_LIMIT, WORKSPACE_PHOTO_LIMIT } from './reelSelection';
import { PickerPhotoCard } from './PickerPhotoCard';
import type { V4Media, V4Preset } from './types';
import { useStudioUnitScope } from '@/features/shoot-units/useStudioUnitScope';
import { ShootUnitScopeBar } from '@/features/shoot-units/ShootUnitScope';

interface Props { open: boolean; onClose: () => void; selected: V4Media[]; preset: V4Preset; reelLimit?: number; initialShoot?: (StudioShootRef & { selectedFileIds?: number[] }) | null; onSelect: (media: V4Media[], label: string) => void }
export function MediaPicker({ open, onClose, selected, preset, reelLimit = DEFAULT_REEL_LIMIT, initialShoot, onSelect }: Props) {
  const fullShoot = preset.id === 'full-shoot';
  const [search, setSearch] = useState('');
  const [shoots, setShoots] = useState<StudioShootRef[]>([]);
  const [active, setActive] = useState<StudioShootRef | null>(initialShoot || null);
  const [photos, setPhotos] = useState<SourceMedia[]>([]);
  const [tab, setTab] = useState<SourceTab>('raw');
  const [selection, setSelection] = useState<V4Media[]>(selected);
  const seededShoot = useRef<StudioShootRef | null>(null);
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const { scopeShoot, scopedPhotos } = useStudioUnitScope(active?.id, photos);
  const { tiles, rawCount, editedCount, retryMerge } = usePickerSources(scopedPhotos, open && !!active && !loading && !fullShoot, tab);
  const available = tiles.flatMap(tile => tile.media ? [tile.media] : []);
  useEffect(() => { if (open) { setSelection(selected); setError(null); } }, [open, selected]);
  useEffect(() => { if (initialShoot) { setActive(initialShoot); setTab('raw'); setLabels(prev => ({ ...prev, [initialShoot.id]: initialShoot.address || initialShoot.label })); } }, [initialShoot]);
  useEffect(() => {
    if (!open || active) return;
    let current = true;
    setLoading(true); setError(null);
    const timer = window.setTimeout(() => {
      studioService.searchShoots(search).then(items => { if (current) setShoots(items); }).catch(e => { if (current) setError(studioError(e)); }).finally(() => { if (current) setLoading(false); });
    }, 250);
    return () => { current = false; window.clearTimeout(timer); };
  }, [search, open, active]);
  useEffect(() => {
    if (!active || !open) return;
    let current = true; setLoading(true); setPhotos([]); setError(null);
    studioService.getShootMedia(active.id, preset.workflow).then(items => {
      if (current) {
        setPhotos(items);
        if (fullShoot) setSelection(items.filter(item => !item.workflowStage || item.workflowStage === 'todo').map(sourceMedia));
        // Navigation carries only intent. Resolve it against the newly authorized, edited files.
        if (!fullShoot && active === initialShoot && initialShoot.selectedFileIds?.length && seededShoot.current !== active) {
          seededShoot.current = active;
          const edited = new Map(buildPickerTiles(items, 'edited').flatMap(({ media }) =>
            media?.fileId && media.kind === 'image' && media.shootId === active.id ? [[media.fileId, media] as const] : []));
          const ids = [...new Set(initialShoot.selectedFileIds)];
          const matched = ids.flatMap(id => edited.get(id) ?? []);
          setSelection(matched);
          if (matched.length) setTab('edited');
          if (matched.length < ids.length) setError('Some selected photos are unavailable in this editor. Review the available files.');
        }
        if (!items.some(m => !m.workflowStage || m.workflowStage === 'todo')) setTab('edited');
      }
    }).catch(e => { if (current) setError(studioError(e)); }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [active, open, preset.workflow, fullShoot, initialShoot]);
  const toggle = (media: V4Media) => setSelection(items => items.some(m => m.id === media.id) ? items.filter(m => m.id !== media.id) : [...items.filter(m => !m.fileId || !media.stackFileIds?.includes(m.fileId)), media]);
  const selectAll = () => setSelection(prev => [...prev.filter(m => !available.some(p => p.id === m.id || (m.fileId && p.stackFileIds?.includes(m.fileId)))), ...available]);
  const browseShoot = (shoot: StudioShootRef) => {
    setPhotos([]); setTab('raw'); setActive(shoot);
    setLabels(prev => ({ ...prev, [shoot.id]: shoot.address || shoot.label }));
  };
  const upload = async (files: FileList | File[]) => {
    if (!files.length || uploading) return;
    setUploading(true); setError(null);
    try {
      const result = await studioService.upload(Array.from(files), preset.workflow, (_, percent) => setProgress(percent));
      const media: V4Media[] = result.accepted.map(m => ({ id: `upload:${m.id}`, mediaRef: m.mediaRef, name: m.filename, kind: m.mediaType === 'video' ? 'video' : m.mediaType === 'raw' ? 'raw' : 'image', url: m.previewUrl || m.url, thumbnailUrl: m.previewUrl || m.url }));
      setSelection(prev => [...prev, ...media]);
      if (result.rejected.length) setError(result.rejected.map(r => `${r.filename}: ${r.violations.map(v => v.message).join(', ')}`).join('\n'));
    } catch (e) { setError(studioError(e)); } finally { setUploading(false); if (fileInput.current) fileInput.current.value = ''; }
  };
  const finish = () => {
    const ids = [...new Set(selection.map(m => m.shootId).filter(Boolean))];
    const label = ids.length > 1 ? `${ids.length} shoots` : ids.length ? labels[String(ids[0])] || shoots.find(s => s.id === ids[0])?.address || 'Selected shoot' : 'Uploaded media';
    onSelect(selection, label); onClose();
  };
  return <Dialog open={open} onOpenChange={v => !v && onClose()}><DialogContent aria-describedby={undefined} className="v4-media-dialog flex h-[min(900px,94dvh)] w-[96vw] max-w-7xl flex-col gap-0 overflow-hidden rounded-xl p-0 [&>button:last-child]:top-3">
    <header className="flex h-14 shrink-0 items-center gap-1.5 border-b px-3 pr-12 sm:gap-3">
      {active ? <>
        <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label="Back to shoots" title="Shoot library" onClick={() => setActive(null)}><ArrowLeft size={17} /></Button>
        <DialogTitle className="min-w-0 flex-1 truncate text-sm" title={active.address || active.label}>{active.address || active.label}</DialogTitle>
        {!fullShoot && <Tabs value={tab} onValueChange={value => setTab(value as SourceTab)} className="shrink-0"><TabsList aria-label="Photo source" className="h-9"><TabsTrigger value="raw" className="gap-1 px-2 text-xs sm:px-3">Raw<span className="hidden sm:inline">({rawCount})</span></TabsTrigger><TabsTrigger value="edited" className="gap-1 px-2 text-xs sm:px-3">Edited<span className="hidden sm:inline">({editedCount})</span></TabsTrigger></TabsList></Tabs>}
        {!fullShoot && !loading && tiles.length > available.length && <span className="hidden shrink-0 text-xs text-muted-foreground lg:inline">{tiles.length - available.length} not ready</span>}
        {!fullShoot && <Button size="sm" variant="outline" className="h-8 shrink-0 px-2 sm:px-3" aria-label="Select all" title={`Select ${available.length} available photos`} disabled={loading || !available.length} onClick={selectAll}><CheckCheck size={16} className="sm:hidden" /><span className="hidden sm:inline">Select all</span></Button>}
      </> : <>
        <FolderOpen size={18} className="hidden shrink-0 text-primary sm:block" />
        <DialogTitle className="shrink-0 text-sm">Add media</DialogTitle>
        <div className="relative ml-auto min-w-0 flex-1 sm:max-w-sm"><Search size={15} className="absolute left-2.5 top-2.5 text-muted-foreground" /><Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search shoots…" aria-label="Search shoots" className="h-9 pl-8" /></div>
      </>}
      {!fullShoot && <Button variant="ghost" size="sm" className="h-8 shrink-0 px-2" aria-label={uploading ? `Uploading ${Math.round(progress)}%` : 'Upload media'} title="Upload media" disabled={uploading} onClick={() => fileInput.current?.click()}>{uploading ? <Loader2 size={16} /> : <UploadCloud size={16} />}<span className="hidden text-xs lg:inline">{uploading ? `${Math.round(progress)}%` : 'Upload'}</span></Button>}
    </header>
    {active && !fullShoot && <ShootUnitScopeBar shoot={scopeShoot} disabled={uploading} />}
    <section className="flex min-h-0 min-w-0 flex-1 flex-col" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (!fullShoot) void upload(e.dataTransfer.files); }}>
        {error && <p role="alert" className="shrink-0 whitespace-pre-line bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}
        <div className="min-h-0 flex-1 overflow-y-auto p-2 sm:p-3">
          {loading ? <div className="flex h-36 items-center justify-center gap-2 text-muted-foreground"><Loader2 size={18} />Loading media…</div> : active && fullShoot && selection.length > 0 ? <div className="flex min-h-48 flex-col items-center justify-center gap-3 p-6 text-center"><CheckCheck size={28} className="text-primary" /><h3 className="text-lg font-medium">The complete shoot is included</h3><p className="max-w-md text-sm text-muted-foreground">All {selection.length} original exposures will be edited together. HDR stacks are combined automatically during editing.</p><p className="text-sm text-muted-foreground">There is no need to select or merge individual photos.</p></div> : active ? <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">{tiles.map(tile => <PickerPhotoCard key={tile.id} tile={tile} selected={!!tile.media && selection.some(s => s.id === tile.media?.id)} onSelect={toggle} onRetry={() => retryMerge(tile.id)} />)}</div> : <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{shoots.map(shoot => <article key={shoot.id} className="overflow-hidden rounded-xl border bg-card"><button className="relative block aspect-[2/1] w-full bg-muted/30" onClick={() => browseShoot(shoot)}>{shoot.thumbnailUrl ? <StudioImage src={shoot.thumbnailUrl} alt="" className="h-full w-full object-cover" /> : <FolderOpen className="absolute inset-0 m-auto text-muted-foreground" size={32} />}<span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-1 text-[10px] text-white">{fullShoot ? 'Full shoot' : 'Browse photos'} <ChevronRight size={10} className="inline" /></span></button><div className="flex items-center gap-2 p-3"><div className="min-w-0 flex-1"><h3 className="truncate text-sm font-medium">{shoot.address || shoot.label}</h3><p className="truncate text-xs text-muted-foreground">{shoot.location}</p></div><Button variant="outline" size="sm" onClick={() => browseShoot(shoot)}>{fullShoot ? 'Use full shoot' : 'Choose photos'}</Button></div></article>)}</div>}
          {!loading && !error && !(active ? fullShoot ? selection : tiles : shoots).length && <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-center"><EmptyState icon={!active && search.trim() ? "search" : "photos"} title={<>{active ? `No compatible ${fullShoot ? 'original' : tab} media in this shoot.` : search.trim() ? 'No shoots match your search.' : 'No shoots are available to your account yet.'}</>} size="compact" />{!active && search.trim() ? <Button variant="outline" onClick={() => setSearch('')}>Clear Search</Button> : !fullShoot && <Button variant="outline" onClick={() => fileInput.current?.click()}>Upload media</Button>}</div>}
        </div>
    </section>
    {selection.length > WORKSPACE_PHOTO_LIMIT
      ? <p role="alert" className="shrink-0 border-t bg-card px-3 py-2 text-xs">This project supports {WORKSPACE_PHOTO_LIMIT} source photos. Remove {selection.length - WORKSPACE_PHOTO_LIMIT} to continue.</p>
      : preset.kind === 'video' && preset.id !== 'video-editor' && selection.length > reelLimit &&
      <p role="status" className="shrink-0 border-t bg-card px-3 py-2 text-xs">All {selection.length} photos stay available. Choose up to {reelLimit} for this reel in the next step.</p>}
    <footer className="flex h-14 shrink-0 items-center gap-3 border-t bg-card px-3"><div className="hidden gap-1.5 sm:flex">{selection.slice(0, 3).map(m => <div key={m.id} className="relative"><StudioImage src={m.thumbnailUrl} alt="" className="h-8 w-10 rounded object-cover" /><button className="absolute -right-1 -top-1 rounded-full bg-background p-0.5" aria-label={`Remove ${m.name}`} disabled={fullShoot} onClick={() => toggle(m)}><X size={12} /></button></div>)}</div><p className="text-xs font-medium">{selection.length} {fullShoot ? 'included' : 'selected'}</p>{!fullShoot && <button onClick={() => setSelection([])} className="text-xs text-muted-foreground hover:text-foreground" aria-label="Clear selection">Clear</button>}<Button size="sm" className="ml-auto h-8" disabled={!selection.length || selection.length > WORKSPACE_PHOTO_LIMIT || uploading || loading || (fullShoot && !active)} onClick={finish}>{fullShoot ? 'Use full shoot' : `Use ${selection.length} ${selection.length === 1 ? 'photo' : 'photos'}`}<ChevronRight size={16} className="ml-1" /></Button></footer>
    <input ref={fileInput} type="file" multiple className="hidden" accept="image/*,.cr2,.cr3,.nef,.arw,.dng,.raf,.orf,.rw2" onChange={e => e.target.files && void upload(e.target.files)} />
  </DialogContent></Dialog>;
}
