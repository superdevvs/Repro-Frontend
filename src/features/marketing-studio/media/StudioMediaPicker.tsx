import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, Expand, GripVertical, Image, Images, LoaderCircle, Search, SlidersHorizontal, Upload, X } from 'lucide-react';
import { studio } from '../social/studioApi';
import { maxPicks, mediaShoots, resolvePhotos, shootPhotos, type MediaFilters } from './mediaApi';
import type { OpenMediaOptions, StudioMediaItem } from './types';
import s from './Media.module.css';

interface Props {
  scope: string;
  staff: boolean;
  options: OpenMediaOptions;
  initial: StudioMediaItem[];
  uploads: StudioMediaItem[];
  notice: string;
  objectUrl: (blob: Blob) => string;
  addUpload: (photo: StudioMediaItem) => void;
  close: () => void;
  apply: (photos: StudioMediaItem[]) => void;
}

function Photo({ item, large = false }: { item: StudioMediaItem; large?: boolean }) {
  const [alternate, setAlternate] = useState(false);
  const [fallback, setFallback] = useState('');
  const direct = alternate ? '' : large ? item.url : item.thumbnail;
  const src = direct || fallback;
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (direct || failed || !box.current) return;
    const controller = new AbortController();
    let url = '';
    const load = () => {
      void studio.asset(item.id, controller.signal).then(blob => {
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setFallback(url);
      }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    };
    const observer = typeof IntersectionObserver !== 'undefined' && new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { observer && observer.disconnect(); load(); }
    });
    if (observer) observer.observe(box.current);
    else load();
    return () => { controller.abort(); if (observer) observer.disconnect(); if (url) URL.revokeObjectURL(url); };
  }, [item.id, failed, direct]);
  return <span ref={box} className={s.image}>{src && !failed
    ? <img loading={large ? 'eager' : 'lazy'} draggable={false} src={src} alt=""
        onError={() => src.startsWith('blob:') ? setFailed(true) : setAlternate(true)} />
    : failed ? <Image size={20} aria-label="Preview unavailable" /> : <LoaderCircle className="animate-spin" size={16} />}</span>;
}

function reorder(items: StudioMediaItem[], index: number, target: number) {
  if (index < 0 || target < 0 || index >= items.length || target >= items.length || target === index) return items;
  const next = [...items];
  next.splice(target, 0, next.splice(index, 1)[0]);
  return next;
}

const noFilters = { q: '', client: '', photographer: '', month: '' };
const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];

export function StudioMediaPicker({ scope, staff, options, initial, uploads, notice, objectUrl, addUpload, close, apply }: Props) {
  const min = Math.max(1, options.min ?? 1);
  const max = Math.min(maxPicks, options.max ?? maxPicks);
  const [chosen, setChosen] = useState(() => initial.filter(item => !options.shootsOnly || !!item.fileId).slice(0, max));
  const [tab, setTab] = useState<'shoots' | 'uploads' | 'chosen'>(() => options.shootsOnly ? 'shoots' : options.tab || 'shoots');
  const [details, setDetails] = useState(false);
  const [preview, setPreview] = useState<number | null>(null);
  const [activeId, setActive] = useState<number | undefined>(chosen[0]?.shootId);
  const [filter, setFilter] = useState(false);
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(noFilters);
  const [sort, setSort] = useState<MediaFilters['sort']>('new');
  const [search, setSearch] = useState(noFilters);
  const [info, setInfo] = useState(notice);
  const [busy, setBusy] = useState('');
  const latestSelection = useRef(chosen);
  useLayoutEffect(() => { latestSelection.current = chosen; }, [chosen]);
  const controller = useRef<AbortController>();
  const uploadInput = useRef<HTMLInputElement>(null);
  const dragging = useRef(-1);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const filtering = form !== search;
  useEffect(() => {
    if (!filtering) return;
    const timer = window.setTimeout(() => { setSearch(form); setPage(1); }, 275);
    return () => window.clearTimeout(timer);
  }, [form, filtering]);
  const query = useQuery({
    queryKey: ['marketing-media', scope, search, sort, page],
    queryFn: ({ signal }) => mediaShoots({ ...search, sort, page }, signal),
    retry: false, refetchOnWindowFocus: false, gcTime: 0,
    enabled: tab === 'shoots',
  });
  const selected = new Map(chosen.map((item, idx) => [item.id, idx + 1]));
  // Never offer photos from the previous query during the search debounce.
  const listings = filtering || query.isError ? [] : query.data?.listings || [];
  const currentShoot = listings.find(shoot => shoot.shootId === activeId);
  const active = currentShoot ?? listings[0];
  const isShoots = tab === 'shoots';
  const isOrder = tab === 'chosen';
  const photos = isOrder ? chosen : tab === 'uploads' ? uploads : active ? shootPhotos(active) : [];
  const viewing = preview === null ? null : photos[preview];
  const count = photos.filter(photo => selected.has(photo.id)).length;
  const all = !!photos.length && count === photos.length;
  const filtered = Object.values(form).some(Boolean);
  const hasFilters = !!(form.client || form.photographer || form.month);
  useEffect(() => { if (body.current) body.current.scrollTop = 0; }, [active?.id, tab]);

  const chooseTab = (next: typeof tab) => {
    setTab(next); setDetails(false); setPreview(null);
  };
  const toggle = (photo: StudioMediaItem) => {
    setInfo('');
    if (selected.has(photo.id)) {
      setChosen(prev => prev.filter(item => item.id !== photo.id));
      if (isOrder) setPreview(null);
    } else if (max === 1) setChosen([photo]);
    else if (chosen.length < max) setChosen(prev => [...prev, photo]);
    else setInfo('Choose up to ' + max + ' photos.');
  };
  const toggleAll = () => {
    const ids = new Set(photos.map(p => p.id));
    if (all) setChosen(chosen.filter(item => !ids.has(item.id)));
    else {
      const next = [...chosen, ...photos.filter(p => !selected.has(p.id))];
      setChosen(next.slice(0, max));
      if (next.length > max) setInfo('Only the first ' + max + ' photos were selected.');
    }
  };
  const upload = async (files: File[]) => {
    if (busy || options.shootsOnly || !files.length) return;
    const current = new AbortController();
    controller.current = current;
    const added: StudioMediaItem[] = [];
    const room = max === 1 ? 1 : max - chosen.length;
    setInfo('');
    chooseTab('uploads');
    for (const file of files.slice(0, Math.min(room, 40))) {
      if (!allowedTypes.includes(file.type) || !file.size || file.size > 10485760) continue;
      setBusy('Uploading ' + file.name);
      try {
        const uploaded = await studio.upload(file, current.signal);
        if (current.signal.aborted) return;
        if (!uploaded.mime.startsWith('image/')) continue;
        const url = objectUrl(file);
        const item = { ...uploaded, file, url, thumbnail: url };
        addUpload(item);
        added.push(item);
      } catch { if (current.signal.aborted) return; }
    }
    // Uploads remain available even if the user changed or cleared their picks meanwhile.
    const changed = latestSelection.current !== chosen;
    if (added.length && !changed) {
      const next = [...(max === 1 ? [] : chosen), ...added];
      setChosen([...new Map(next.map(item => [item.id, item])).values()]);
    }
    if (changed && added.length) {
      const result = added.length === files.length ? 'Photos saved in Uploads.' : 'Some photos were saved in Uploads.';
      setInfo(result + ' We kept your newer selection.');
    } else if (added.length !== files.length) {
      setInfo(!room ? 'Remove a selected photo before uploading another.' : 'Some photos could not be added. Check the size, selection limit and your connection.');
    }
    setBusy('');
  };
  const finish = async () => {
    if (busy || chosen.length < min || chosen.length > max) return;
    const issue = options.validate?.(chosen);
    if (issue) {
      setInfo(issue);
      return;
    }
    const current = new AbortController();
    controller.current = current;
    setBusy('Preparing photos');
    try {
      const items = await resolvePhotos(chosen, objectUrl, current.signal);
      if (current.signal.aborted) return;
      if (latestSelection.current !== chosen) {
        setBusy('');
        setInfo('Your selection changed. Review it and try again.');
        return;
      }
      apply(items);
    } catch {
      if (!current.signal.aborted) { setBusy(''); setInfo('A photo could not be opened. Review the selection and try again.'); }
    }
  };
  const step = (amount: number) => setPreview(prev => ((prev ?? 0) + amount + photos.length) % photos.length);
  const move = (from: number, to: number) => setChosen(prev => reorder(prev, from, to));
  const keyMove = (event: KeyboardEvent, from: number) => {
    if (isOrder && event.altKey && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault(); move(from, from + (event.key === 'ArrowLeft' ? -1 : 1));
    }
  };
  const title = staff ? 'Select shoot' : 'My shoots';
  const heading = isOrder ? 'Selected photos' : !isShoots ? 'Your uploads' : active?.address;
  const chooseFiles = () => uploadInput.current?.click();

  return <Dialog.Root open onOpenChange={open => { if (!open) close(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className={s.overlay} />
      <Dialog.Content className={s.dialog}
        onOpenAutoFocus={event => { if (window.innerWidth < 700) event.preventDefault(); }}
        onDragOver={e => e.preventDefault()}
        onDrop={e => { e.preventDefault(); if (!options.shootsOnly && e.dataTransfer.files.length) void upload(Array.from(e.dataTransfer.files)); }}
      >
        <header className={s.header}>
          <Dialog.Title>{title}</Dialog.Title>
          <Dialog.Description className="sr-only">Choose authorized listing photos and arrange the order before continuing.</Dialog.Description>
          <nav aria-label="Media source">
            <button aria-pressed={isShoots} onClick={() => chooseTab('shoots')}>{staff ? 'Shoots' : 'My shoots'}</button>
            {!options.shootsOnly && <button aria-pressed={tab === 'uploads'} onClick={() => chooseTab('uploads')}>Uploads</button>}
            <button aria-pressed={isOrder} onClick={() => chooseTab('chosen')}>Selected{chosen.length > 0 && <span>{chosen.length}</span>}</button>
          </nav>
          <Dialog.Close aria-label="Close media picker"><X size={20} /></Dialog.Close>
        </header>
        <div className={s.body} data-phase={isShoots ? details && currentShoot ? 'photos' : 'browse' : 'single'}>
          {isShoots && <aside className={s.sidebar}>
            <div className={s.controls}>
              <div className={s.row}>
                <label className={s.search}><Search size={17} />
                  <input autoComplete="off" aria-label="Search shoots" type="search" maxLength={120} value={form.q}
                    onChange={e => setForm({ ...form, q: e.target.value })}
                    placeholder={staff ? 'Address, client or shoot ID' : 'Address or shoot ID'} /></label>
                <button aria-label="Filters" aria-expanded={filter} className={s.outline} data-on={filter || hasFilters} onClick={() => setFilter(!filter)}><SlidersHorizontal size={17} /></button>
              </div>
              {filter && <div className={s.filters}>
                {staff && <>
                  <label>Client<input type="search" maxLength={100} value={form.client} onChange={e => setForm({ ...form, client: e.target.value })} placeholder="Any" /></label>
                  <label>Photographer<input type="search" maxLength={100} value={form.photographer} onChange={e => setForm({ ...form, photographer: e.target.value })} placeholder="Any" /></label>
                </>}
                <label>Delivered<input type="month" value={form.month} onChange={e => setForm({ ...form, month: e.target.value })} /></label>
              </div>}
              <div className={s.row}>
                {filtered ? <button className={s.link} onClick={() => { setForm(noFilters); setSearch(noFilters); setPage(1); }}>Clear filters</button> : <strong>Released shoots</strong>}
                <select aria-label="Sort shoots" value={sort} onChange={e => { setSort(e.target.value as MediaFilters['sort']); setPage(1); }}>
                  <option value="new">Newest first</option><option value="old">Oldest first</option><option value="address">Address A–Z</option>
                </select>
              </div>
            </div>
            <div className={s.list} key={page}>
              {filtering || query.isPending ? <p role="status">Loading shoots…</p> : query.isError ? <p role="alert">Shoots could not load. <button className={s.link} onClick={() => void query.refetch()}>Retry</button></p> : !listings.length ?
                <p>{query.data?.hasMore ? 'No eligible photos on this page. Try the next page.' : 'No released photos match this search.'}</p> :
                listings.map(shoot => {
                  const n = shoot.assets.filter(asset => selected.has(asset.id)).length;
                  return <button className={s.shoot} key={shoot.id} aria-pressed={shoot.id === active?.id}
                    onClick={() => { setActive(shoot.shootId); setDetails(true); }}>
                    <Photo item={shootPhotos(shoot)[0]} />
                    <span><strong>{shoot.address}</strong><small>{[shoot.city, shoot.state].filter(Boolean).join(', ')}{shoot.deliveredAt && ' · ' + new Date(shoot.deliveredAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small>
                      <small>{staff && shoot.client ? shoot.client + ' · ' : ''}{shoot.assetCount} {shoot.assetCount === 1 ? 'photo' : 'photos'}</small></span>
                    {n ? <b>{n}</b> : <ChevronRight size={16} />}
                  </button>;
                })}
            </div>
            {!filtering && (page > 1 || query.data?.hasMore) && <div className={s.pagination}>
              <button disabled={page === 1} aria-label="Previous shoots" onClick={() => setPage(page - 1)}><ChevronLeft size={18} /></button>Page {page}
              <button disabled={!query.data?.hasMore} aria-label="Next shoots" onClick={() => setPage(page + 1)}><ChevronRight size={18} /></button>
            </div>}
          </aside>}
          <section className={s.detail} ref={body} aria-label="Photos">
            {isShoots && <button className={s.back} onClick={() => setDetails(false)}><ArrowLeft size={17} />Shoots</button>}
            {heading && <div className={s.heading}>
              <div className={s.row}><h3>{heading}</h3>
                {tab === 'uploads' && <button disabled={!!busy} className={s.outline} onClick={chooseFiles}><Upload size={15} />Upload</button>}
              </div>
              <p>{isOrder ? 'Drag to reorder or use the arrows.' : tab === 'uploads' ? 'JPEG, PNG or WebP · Up to 10 MiB each · Saved privately in Studio' :
                active && ['#' + active.shootId, staff && active.client, staff && active.photographer, active.city, active.state].filter(Boolean).join(' · ')}</p>
              {!!photos.length && <div className={s.row}>
                <strong>{photos.length} {photos.length === 1 ? 'photo' : 'photos'}</strong>
                {isOrder ? <button className={s.link} onClick={() => setChosen([])}>Clear all</button> :
                  max > 1 && <button className={s.link} onClick={toggleAll}>{all ? 'Deselect all' : 'Select all'}</button>}
              </div>}
            </div>}
            {!photos.length ? <div className={s.empty}><Images size={30} />
              {isShoots ? 'Choose a shoot to see its photos.' : isOrder ? <>No photos selected<button className={s.outline} onClick={() => chooseTab('shoots')}>Browse shoots</button></> :
                <>Drop photos here<button disabled={!!busy} className={s.outline} onClick={chooseFiles}>Choose files</button></>}
            </div> :
            <div className={s.grid}>
              {photos.map((item, index) =>
                <figure className={s.tile} key={item.id} draggable={isOrder}
                  onDragStart={e => { dragging.current = index; e.dataTransfer.setData('text/plain', item.name); }}
                  onDragEnd={() => { dragging.current = -1; }}
                  onDrop={e => {
                    if (dragging.current < 0 || !isOrder) return;
                    e.preventDefault(); e.stopPropagation(); move(dragging.current, index); dragging.current = -1;
                  }}
                  onKeyDown={e => keyMove(e, index)}>
                  <button className={s.photo} aria-pressed={selected.has(item.id)}
                    aria-label={(selected.has(item.id) ? 'Remove ' : 'Select ') + item.name} onClick={() => toggle(item)}>
                    <Photo item={item} /><b>{selected.get(item.id) ?? ''}</b>
                  </button>
                  <button className={s.enlarge} aria-label={'Preview ' + item.name} onClick={() => setPreview(index)}><Expand size={15} /></button>
                  <figcaption>{isOrder && <GripVertical size={15} />}<span>{item.name}</span>{isOrder && <>
                    <button disabled={index === 0} aria-label={'Move earlier ' + item.name} onClick={() => move(index, index - 1)}><ArrowLeft size={15} /></button>
                    <button disabled={index === chosen.length - 1} aria-label={'Move later ' + item.name} onClick={() => move(index, index + 1)}><ArrowRight size={15} /></button>
                  </>}</figcaption>
                </figure>)}
            </div>}
          </section>
        </div>
        {(busy || info) && <div className={s.notice} role="status">{busy || info}</div>}
        <footer className={s.footer}>
          <div className={s.row}>{chosen.length ?
            <><button className={s.summary} onClick={() => chooseTab('chosen')}>
              <span>{chosen.slice(0, 3).map(item => <Photo key={item.id} item={item} />)}</span>{chosen.length} selected<ChevronRight size={15} /></button>
              <button className={s.clear} onClick={() => setChosen([])}>Clear</button></> :
            <span>{min > 1 ? 'At least ' + min + ' photos' : max === 1 ? 'Choose a photo' : 'Choose photos'}</span>}
          </div>
          <div className={s.row}>
            <Dialog.Close className={s.cancel}>Cancel</Dialog.Close>
            <button disabled={!!busy || chosen.length < min || chosen.length > max} className={s.primary} onClick={() => void finish()}>
              {chosen.length > 0 && chosen.length < min ? 'Select ' + (min - chosen.length) + ' more' : max === 1 ? 'Use photo' : 'Use selected photos'}<ArrowRight size={16} />
            </button>
          </div>
        </footer>
        {!options.shootsOnly && <input ref={uploadInput} type="file" accept={allowedTypes.join(',')} hidden multiple={max > 1}
          onChange={e => { void upload(Array.from(e.target.files || [])); e.target.value = ''; }} />}
        {viewing && <Dialog.Root open onOpenChange={open => { if (!open) setPreview(null); }}>
          <Dialog.Portal>
            <Dialog.Overlay className={s.shade} />
            <Dialog.Content className={s.preview} aria-describedby={undefined}
              onKeyDown={e => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); }}>
              <div className={s.row}><Dialog.Title>{viewing.name}</Dialog.Title><Dialog.Close aria-label="Close preview"><X size={20} /></Dialog.Close></div>
              <div className={s.show}>
                <button aria-label="Previous photo" onClick={() => step(-1)}><ChevronLeft size={25} /></button>
                <Photo key={viewing.id} item={viewing} large />
                <button aria-label="Next photo" onClick={() => step(1)}><ChevronRight size={25} /></button>
              </div>
              <button className={s.primary} onClick={() => toggle(viewing)}>{selected.has(viewing.id) ? <><Check size={16} />Selected · Remove</> : 'Select photo'}</button>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
