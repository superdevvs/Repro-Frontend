import { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { apiClient } from '@/services/api';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { getStoredAuthToken } from '@/utils/authToken';
import { toast } from 'sonner';

export type StudioFormat = 'reel' | 'presentation' | 'book' | 'social' | 'print';
export type StudioMode = 'save' | 'draft';
export type ProjectInfo = {
  project_id: string;
  version: number;
  title: string;
  format: StudioFormat;
  mode: StudioMode;
  updated_at: string;
  preview_asset_id?: string;
  preview_mime?: string;
};
export type StudioProject = ProjectInfo & { document: Record<string, unknown> };
export type StudioPlan = {
  title: string;
  summary: string;
  accent: string;
  shots: {
    id: string;
    assetIndex: number;
    title: string;
    caption: string;
    duration: number;
    motion: string;
    transition: 'cut' | 'dissolve' | 'wipe';
    audio: string;
  }[];
  pages: {
    id: string;
    assetIndex: number;
    title: string;
    body: string;
    caption: string;
    notes: string;
    layout: 'cover' | 'feature' | 'gallery' | 'detail' | 'closing';
  }[];
};
export type Proposal = { edit_id: string; plan: StudioPlan };
type Quote = {
  quote_id: string;
  amount_cents: number;
  available_cents: number;
  remaining_cents: number;
  can_save: boolean;
};
type Receipt = ProjectInfo & {
  receipt_id: string;
  amount_cents: number;
  remaining_cents: number;
  social_version?: number;
};
const base = '/marketing-studio/robbie';
export const projectApi = {
  list: async (page = 1, signal?: AbortSignal) =>
    (
      await apiClient.get<{ projects: ProjectInfo[]; has_more: boolean }>(base + '/projects', {
        params: { page },
        signal,
      })
    ).data,
  open: async (id: string, signal?: AbortSignal, version?: number) =>
    (
      await apiClient.get<StudioProject>(base + '/projects/' + encodeURIComponent(id), {
        params: { version },
        signal,
      })
    ).data,
};
const dollars = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n / 100);
const status = (error: unknown) => (error as { response?: { status?: number } })?.response?.status;
function reason(e: unknown, planning = false) {
  switch (status(e)) {
    case 401:
    case 403:
      return 'Reopen the editor with the account that started this design.';
    case 409:
      return 'The design or its price changed. Check your saved projects before trying again.';
    case 402:
      return 'You need more editing credit. Your work is still open.';
    case 413:
    case 422:
      return planning
        ? 'Check your brief and listing details, then try again.'
        : 'Check the design, media and title, then retry the save.';
    case 429:
      return 'Please wait a moment before trying again.';
    default:
      return planning
        ? 'Robbie is unavailable right now. Keep editing manually or try again later.'
        : 'Could not confirm your save. Retry here to check the same request.';
  }
}
type Options = { id?: string; version?: number; editIds?: string[]; onSaved?: (receipt: Receipt) => void };
type Confirmation = { quote: Quote; label: string; resolve: (ok: boolean) => void };

// Only explicit saves reach this hook. A retry after losing the response must reuse both
// the quote and the idempotency key, even if the original write was already committed.
export function useStudioProject(format: StudioFormat, project?: StudioProject, options: Options = {}) {
  const [id] = useState(() => project?.project_id || options.id || crypto.randomUUID());
  const version = useRef(project?.version ?? options.version ?? (options.id ? undefined : 0));
  const [accepted, setAccepted] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<Confirmation>();
  const [message, setMessage] = useState('');
  const lock = useRef(false);
  const [token] = useState(() => getStoredAuthToken());
  const retry = useRef<{ input: string; quote: Quote; key: string }>();
  const planner = useRef<{ input: string; key: string }>();
  const controller = useRef<AbortController>();
  const resolver = useRef<(ok: boolean) => void>();
  const ids = options.editIds ?? accepted;
  useEffect(() => {
    const c = new AbortController();
    controller.current = c;
    return () => {
      c.abort();
      resolver.current?.(false);
    };
  }, []);
  useEffect(() => {
    if (!ids.length && !busy) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [ids.length, busy]);
  function check() {
    const signal = controller.current?.signal;
    if (!signal || signal.aborted || token !== getStoredAuthToken()) throw Error('Account changed');
    return signal;
  }
  async function revision() {
    if (version.current === undefined && options.version !== undefined) version.current = options.version;
    if (version.current === undefined) {
      try {
        version.current = (await projectApi.open(id, check())).version;
      } catch (e) {
        if (status(e) !== 404) throw e;
        version.current = 0;
      }
    }
    return { project_id: id, version: version.current };
  }
  async function post<T>(path: string, body: unknown) {
    const { data } = await apiClient.post<T>(base + path, body, { signal: check(), timeout: 90000 });
    check();
    return data;
  }
  function finish(ok: boolean) {
    resolver.current?.(ok);
    resolver.current = undefined;
    setConfirm(undefined);
  }
  async function generate(brief: string, context: Record<string, unknown> = {}): Promise<Proposal> {
    if (lock.current || !brief.trim()) throw Error('Enter a brief and wait for any current work to finish.');
    lock.current = true;
    setBusy(true);
    setMessage('');
    try {
      const payload = { ...(await revision()), format, brief: brief.trim(), context };
      const input = JSON.stringify(payload);
      if (planner.current?.input !== input) planner.current = { input, key: crypto.randomUUID() };
      const result = await post<Proposal>('/plan', { ...payload, request_id: planner.current.key });
      planner.current = undefined;
      return result;
    } catch (e) {
      if (status(e) && status(e) !== 409) planner.current = undefined;
      throw Error(reason(e, true));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function save(title: string, document: object, mode: StudioMode = 'save') {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setMessage('');
    try {
      const request = { ...(await revision()), edit_ids: [...new Set(ids)].sort() };
      const payload = {
        ...request,
        format,
        title: title.trim().slice(0, 160) || 'Untitled design',
        document,
        mode,
      };
      const input = JSON.stringify(payload);
      const previous = retry.current?.input === input ? retry.current : undefined;
      const quote = previous?.quote ?? (await post<Quote>('/quote', request));
      if (
        !quote.quote_id ||
        typeof quote.can_save !== 'boolean' ||
        ![quote.amount_cents, quote.available_cents, quote.remaining_cents].every(
          (n) => Number.isSafeInteger(n) && n >= 0,
        ) ||
        (quote.can_save && quote.amount_cents > quote.available_cents)
      )
        throw Error('Invalid quote');
      if (!previous && (quote.amount_cents || !quote.can_save)) {
        const agreed = await new Promise<boolean>((resolve) => {
          resolver.current = resolve;
          setConfirm({ quote, resolve, label: mode === 'draft' ? 'Save draft' : 'Save' });
        });
        if (!agreed || !quote.can_save) return false;
      }
      const key = previous?.key ?? crypto.randomUUID();
      retry.current = { input, quote, key };
      const receipt = await post<Receipt>('/save', {
        ...payload,
        quote_id: quote.quote_id,
        idempotency_key: key,
      });
      // A gateway can return an empty or stale success response. Keep the original
      // request available for replay until the application confirms this exact save.
      if (
        receipt.version !== request.version + 1 ||
        receipt.amount_cents !== quote.amount_cents ||
        (receipt.project_id !== undefined && receipt.project_id !== id) ||
        (receipt.format !== undefined && receipt.format !== format) ||
        (format === 'social' && (!Number.isSafeInteger(receipt.social_version) || !receipt.social_version))
      )
        throw Error('Unconfirmed save');
      version.current = receipt.version;
      retry.current = undefined;
      setAccepted([]);
      options.onSaved?.(receipt);
      toast.success(
        (mode === 'draft' ? 'Draft saved' : 'Design saved') +
          (receipt.amount_cents ? ' · ' + dollars(receipt.amount_cents) + ' editing credit' : ''),
      );
      return true;
    } catch (e) {
      if (status(e) && (status(e) ?? 500) < 500) retry.current = undefined;
      setMessage(reason(e));
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const quote = confirm?.quote;
  const dialog = (
    <Dialog
      open={!!confirm || !!message}
      onOpenChange={(open) => {
        if (!open) {
          finish(false);
          setMessage('');
        }
      }}
    >
      <DialogContent className="max-w-[min(410px,95vw)] rounded-2xl p-6">
        <DialogTitle className="flex items-center gap-2">
          <Sparkles size={19} className="text-violet-500" />
          {message ? 'Save needs attention' : 'Review your save'}
        </DialogTitle>
        <DialogDescription>
          {message ||
            'Your new Robbie edits are included in this save. Saving again without new Robbie work is free.'}
        </DialogDescription>
        {quote && (
          <>
            <dl className="grid grid-cols-2 gap-3 rounded-xl bg-muted p-4 text-sm">
              <dt>Editing credit</dt>
              <dd className="text-right">{dollars(quote.available_cents)}</dd>
              <dt className="font-semibold">Due now</dt>
              <dd className="text-right font-semibold">{dollars(quote.amount_cents)}</dd>
              {quote.can_save && (
                <>
                  <dt>After saving</dt>
                  <dd className="text-right">{dollars(quote.remaining_cents)}</dd>
                </>
              )}
            </dl>
            {!quote.can_save && (
              <p className="text-sm text-destructive">
                You need more editing credit. Your work is still open.
              </p>
            )}
            {quote.can_save && (
              <button
                className="rounded-lg bg-blue-600 p-2.5 text-sm font-semibold text-white"
                onClick={() => finish(true)}
              >
                {confirm.label} · {dollars(quote.amount_cents)}
              </button>
            )}
          </>
        )}
        <button
          className="text-sm font-medium"
          onClick={() => {
            finish(false);
            setMessage('');
          }}
        >
          Keep editing
        </button>
      </DialogContent>
    </Dialog>
  );
  return {
    id,
    busy,
    pending: ids.length > 0,
    generate,
    save,
    dialog,
    accept: (edit: string) => setAccepted((list) => [...new Set([...list, edit])]),
    discard: (edit: string) => setAccepted((list) => list.filter((item) => item !== edit)),
  };
}
export const styleAccent = (result: Proposal, style: number) =>
  [result.plan.accent, '#102039', '#87432d'][style];
