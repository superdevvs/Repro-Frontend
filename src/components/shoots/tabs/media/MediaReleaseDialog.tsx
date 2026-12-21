import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, FileImage, LockKeyhole, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { InlineSpinner } from '@/components/ui/inline-spinner';
import { apiClient } from '@/services/api';
import { normalizeApiError } from '@/services/apiError';
import type { MediaFile } from '@/hooks/useShootFiles';
import { useShootMutationRefresh } from '@/hooks/useShootMutationRefresh';

type State = 'ready' | 'restore' | 'released' | 'blocked';
type Row = {
  id: number;
  filename: string;
  version: number;
  state: State;
  component_id: string | null;
  unit_id: number | null;
  service: string | null;
  unit: string | null;
  reason: string | null;
  payment_locked: boolean;
};
type Review = { revision: string; files: Row[] };
type Result = { status: 'restored' | 'released' | 'pending' | 'failed' };
type Props = {
  shootId: string | number;
  unitId?: string | null;
  files: MediaFile[];
  selected: Set<string>;
  onChanged: () => void;
};

const labels: Record<State, string> = { ready: 'Ready', restore: 'Hidden', released: 'Released', blocked: 'Unavailable' };
const countLabel = (count: number) => count + (count === 1 ? ' file' : ' files');

export function MediaReleaseDialog(props: Props) {
  const [open, setOpen] = useState(false);
  return <>
    <Button type="button" size="sm" variant="outline" className="h-9 shrink-0 gap-1.5 text-xs sm:h-8"
      aria-haspopup="dialog" onClick={() => setOpen(true)}><Send aria-hidden className="size-3.5" />Release media</Button>
    {open && <ReviewRelease {...props} close={() => setOpen(false)} />}
  </>;
}

function ReviewRelease({ shootId, unitId, files, selected, onChanged, close }: Props & { close: () => void }) {
  const path = '/shoots/' + shootId + '/media-release';
  const refresh = useShootMutationRefresh();
  const [review, setReview] = useState<Review>();
  const [tab, setTab] = useState<State>('ready');
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [component, setComponent] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [outcome, setOutcome] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const original = useRef(new Set([...selected].map(Number)));
  const originalVersions = useRef(new Map(files.map(file => [Number(file.id), file.content_version])));
  const operation = useRef<{ signature: string; key: string }>();
  const buttonsDisabled = busy || loading;
  const previewFiles = useMemo(() => new Map(files.map(file => [Number(file.id), file])), [files]);

  useEffect(() => {
    const request = new AbortController();
    setLoading(true);
    setReview(undefined);
    setComponent('');
    setPicked(new Set());
    apiClient.get<{ data: Review }>(path, { signal: request.signal }).then(({ data }) => {
      if (request.signal.aborted) return;
      const rows = data.data.files.filter(file => !unitId || String(file.unit_id) === String(unitId));
      const selectedRows = !reload ? rows.filter(row => original.current.has(row.id)
        && (originalVersions.current.get(row.id) ?? row.version) === row.version) : [];
      if (!reload && rows.some(row => original.current.has(row.id) && (originalVersions.current.get(row.id) ?? row.version) !== row.version)) {
        setError('A selected file changed. Review the current version before selecting it again.');
      }
      const order: State[] = ['ready', 'restore', 'released', 'blocked'];
      const initial = order.find(state => selectedRows.some(row => row.state === state))
        ?? order.find(state => rows.some(row => row.state === state)) ?? 'ready';
      setTab(initial);
      setPicked(new Set(selectedRows.filter(row => row.state === initial).map(row => row.id)));
      setReview({ ...data.data, files: rows });
    }).catch(cause => {
      if (!request.signal.aborted) setError(normalizeApiError(cause).message);
    }).finally(() => { if (!request.signal.aborted) setLoading(false); });
    return () => request.abort();
  }, [path, unitId, reload]);

  const rows = review?.files ?? [];
  const byState = rows.filter(row => row.state === tab);
  const components = new Map(byState.map(row => [row.component_id, [row.unit, row.service].filter(Boolean).join(' · ')]));
  const displayed = byState.filter(row => !component || row.component_id === component);
  const changeable = tab === 'ready' || tab === 'restore';
  const chosen = changeable ? displayed.filter(row => picked.has(row.id)) : [];
  const locked = chosen.filter(row => row.payment_locked).length;
  const restore = tab === 'restore';
  const verb = restore ? 'Restore' : 'Release';
  const select = (id: number) => setPicked(previous => {
    const next = new Set(previous);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const apply = async () => {
    if (buttonsDisabled || !review || !chosen.length) return;
    const body = { action: restore ? 'restore' : 'release', file_ids: chosen.map(row => row.id),
      revision: review.revision, confirmed: true, reason: note.trim() };
    const signature = JSON.stringify(body);
    if (operation.current?.signature !== signature) operation.current = { signature, key: crypto.randomUUID() };
    const key = operation.current.key;
    setBusy(true);
    setError('');
    setOutcome('');
    try {
      let result = (await apiClient.post<{ data: Result }>(path, { ...body, idempotency_key: key })).data.data;
      for (let attempt = 0; result.status === 'pending' && attempt < 12; attempt++) {
        await new Promise(resolve => window.setTimeout(resolve, 850));
        result = (await apiClient.get<{ data: Result }>(path, { params: { operation: key } })).data.data;
      }
      if (result.status === 'failed') {
        setError('Release could not be confirmed. Review the current files and try again.');
      } else if (result.status === 'pending') {
        setOutcome('Delivery is still processing. Refresh to check which files were released.');
      } else {
        setOutcome(restore ? 'Staff hold removed from ' + countLabel(chosen.length) + '. Review Ready for files still awaiting delivery.'
          : 'Released ' + countLabel(chosen.length) + '. Existing payment requirements still apply.');
      }
      setNote('');
      setReload(value => value + 1);
      refresh(shootId);
      onChanged();
    } catch (cause) {
      const problem = normalizeApiError(cause);
      setError(problem.message);
      if ([403, 409, 422].includes(problem.status ?? 0)) setReload(value => value + 1);
    } finally {
      setBusy(false);
    }
  };

  return <Dialog open onOpenChange={open => { if (!open && !busy) close(); }}>
    <DialogContent className="flex max-h-[90dvh] max-w-xl flex-col gap-3 overflow-hidden p-4 sm:p-5">
      <DialogHeader className="pr-6 text-left">
        <DialogTitle>Release media</DialogTitle>
        <DialogDescription>Choose the edited versions to share with the client. Other files keep their current access.</DialogDescription>
      </DialogHeader>
      {error && <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive" role="alert">{error}</p>}
      {outcome && <p className="flex gap-2 rounded-md bg-muted p-2 text-sm" role="status"><CheckCircle2 className="size-4 shrink-0" aria-hidden />{outcome}</p>}
      {loading && <p className="flex items-center gap-2 py-4 text-sm" role="status"><InlineSpinner />Checking files…</p>}
      {review && <>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Filter by client access">
          {(Object.keys(labels) as State[]).map(state => <Button type="button" key={state} size="sm"
            className="h-8 gap-1.5 px-2 text-xs" variant={tab === state ? 'default' : 'outline'} aria-pressed={tab === state}
            disabled={busy} onClick={() => {
              if (tab !== state) { setTab(state); setPicked(new Set()); setComponent(''); }
            }}>{labels[state]} <span className="tabular-nums">{rows.filter(row => row.state === state).length}</span></Button>)}
        </div>
        {byState.length > 0 && <div className="flex items-center justify-between gap-2">
          {components.size > 1 ? <select aria-label="Service" className="h-9 min-w-0 max-w-full rounded-md border bg-background px-2 text-xs"
            value={component} disabled={busy} onChange={event => { setComponent(event.target.value); setPicked(new Set()); }}>
            <option value="">All services</option>
            {[...components].map(([id, name]) => id && <option key={id} value={id}>{name} · {id.split(':')[1]} #{id.split(':')[0]}</option>)}
          </select> : <span className="truncate text-xs text-muted-foreground">{[...components.values()][0]}</span>}
          {changeable && <Button type="button" size="sm" variant="ghost" disabled={busy} className="shrink-0 text-xs"
            onClick={() => setPicked(new Set(chosen.length === displayed.length ? [] : displayed.map(row => row.id)))}>
            {chosen.length === displayed.length ? 'Clear selection' : restore ? 'Select all hidden' : 'Select all ready'}
          </Button>}
        </div>}
        <div className="min-h-0 overflow-y-auto rounded-lg border">
          {!displayed.length && <p className="p-5 text-center text-sm text-muted-foreground">No {labels[tab].toLowerCase()} files in this view.</p>}
          {displayed.map(row => {
            const file = previewFiles.get(row.id);
            const preview = (file?.content_version ?? 1) === row.version ? file?.grid_url || file?.thumbnail_url || file?.thumb : null;
            return <label key={row.id} className={'flex items-center gap-2.5 border-b p-2.5 last:border-0 ' +
                (changeable ? 'cursor-pointer hover:bg-muted/60 ' : '') + (changeable && picked.has(row.id) ? 'bg-primary/5' : '')}>
              {changeable && <input type="checkbox" className="size-4 shrink-0 accent-primary" aria-label={row.filename + ' version ' + row.version}
                checked={picked.has(row.id)} disabled={busy} onChange={() => select(row.id)} />}
              {preview ? <img alt="" loading="lazy" className="h-10 w-14 rounded object-cover" src={preview} />
                : <span className="grid h-10 w-14 shrink-0 place-items-center rounded bg-muted"><FileImage className="size-4" aria-hidden /></span>}
              <span className="min-w-0 flex-1 text-xs">
                <span className="block truncate font-medium" title={row.filename}>{row.filename}</span>
                <span className="block text-muted-foreground">{['v' + row.version, row.unit, row.service].filter(Boolean).join(' · ')}</span>
                {row.reason && <span className="block text-muted-foreground">{row.reason}</span>}
                {row.payment_locked && <span className="mt-0.5 flex items-center gap-1 text-muted-foreground">
                  <LockKeyhole className="size-3" aria-hidden />Payment required for download</span>}
              </span>
            </label>;
          })}
        </div>
        {changeable && displayed.length > 0 && <>
          <input aria-label="Release note" className="h-9 shrink-0 rounded-md border bg-background px-3 text-sm" placeholder="Optional note for shoot history"
            value={note} maxLength={500} disabled={busy} onChange={event => setNote(event.target.value)} />
          <p className="text-xs text-muted-foreground">{restore
            ? 'Previously approved files can become visible immediately. Client gallery choices stay in place.'
            : 'Completing a service may notify the client. ' + (locked ? countLabel(locked) + ' will still require payment for download.' : 'Payment settings stay unchanged.')}</p>
        </>}
      </>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="ghost" size="sm" type="button" className="mr-auto" disabled={buttonsDisabled}
          onClick={() => { setError(''); setOutcome(''); setReload(value => value + 1); }}>Refresh</Button>
        <Button variant="outline" size="sm" type="button" disabled={busy} onClick={close}>Close</Button>
        {review && changeable && <Button type="button" size="sm" disabled={buttonsDisabled || !chosen.length} onClick={() => void apply()}>
          {busy && <InlineSpinner />}{busy ? 'Saving…' : verb + ' ' + countLabel(chosen.length)}
        </Button>}
      </div>
    </DialogContent>
  </Dialog>;
}
