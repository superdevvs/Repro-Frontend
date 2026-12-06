import { useCallback, useEffect, useState } from 'react';
import { API_BASE_URL } from '@/config/env';
import { Button } from '@/components/ui/button';
import { getApiHeaders } from '@/services/api';
import { Plan3dDialog } from './Plan3dDialog';

type PlanStatus = 'queued' | 'processing' | 'ready' | 'failed' | 'unsupported';
type PlanDiagnostic = {
  status: PlanStatus;
  error_code: string | null;
  can_retry: boolean;
  preview_url?: string | null;
  revision?: string | null;
};
type PlanStatusResponse = { enabled?: boolean; data: PlanDiagnostic | null };

const statusLabels: Record<PlanStatus, string> = {
  queued: 'Queued',
  processing: 'Generating…',
  ready: 'Ready',
  failed: 'Generation failed',
  unsupported: 'Unsupported floor plan',
};

const diagnosticLabels: Record<string, string> = {
  artifact_unavailable: 'The generated model file is unavailable.',
  unsupported_source: 'This floor plan file does not contain supported vector data.',
  ambiguous_source: 'The source has floor levels that could not be matched reliably.',
  source_too_large: 'The floor plan exceeds the generation size limit.',
  insufficient_geometry: 'The floor plan does not contain enough usable geometry.',
  invalid_geometry: 'The floor plan geometry did not pass validation.',
  generation_failed: 'The generation job did not complete.',
  source_unavailable: 'The floor plan source is unavailable.',
};

export function Plan3dStatusPanel({ shootId, className, showTitle = true }: {
  shootId: string | number; className?: string; showTitle?: boolean;
}) {
  const path = `/api/shoots/${encodeURIComponent(String(shootId))}/3d-plan`;
  const endpoint = `${API_BASE_URL}${path}`;
  const loadPreview = useCallback(async (signal: AbortSignal) => {
    const response = await fetch(`${endpoint}/preview`, {
      headers: { ...getApiHeaders(), Accept: 'text/html' }, signal, cache: 'no-store', redirect: 'error',
    });
    if (!response.ok || !response.headers.get('content-type')?.startsWith('text/html')) {
      throw new Error('Unable to open the 3D Plan preview.');
    }
    return response.text();
  }, [endpoint]);
  const [plan, setPlan] = useState<PlanDiagnostic | null>();
  const [enabled, setEnabled] = useState<boolean>();
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;
    let loading = false;

    async function load() {
      if (document.hidden || loading || controller.signal.aborted) return;
      window.clearTimeout(timer);
      loading = true;
      let nextCheck: number | undefined = 30000;
      try {
        const response = await fetch(endpoint, { headers: getApiHeaders(), signal: controller.signal, cache: 'no-store' });
        if (controller.signal.aborted) return;
        if (response.status === 401 || response.status === 403) {
          nextCheck = undefined;
          setEnabled(false);
          setPlan(undefined);
          setError('');
          return;
        }
        if (!response.ok) throw new Error('Unable to load 3D Plan status.');
        const { enabled: featureEnabled, data } = await response.json() as PlanStatusResponse;
        if (controller.signal.aborted) return;

        const enabled = featureEnabled !== false;
        setEnabled(enabled);
        setPlan(enabled ? data : undefined);
        setError('');
        if (!enabled) nextCheck = undefined;
        else if (data?.status === 'queued' || data?.status === 'processing') nextCheck = 15000;
      } catch {
        if (!controller.signal.aborted) {
          setPlan(undefined);
          setError('Unable to load 3D Plan status.');
        }
      } finally {
        loading = false;
        if (!controller.signal.aborted && nextCheck !== undefined) {
          timer = window.setTimeout(load, nextCheck);
        }
      }
    }

    void load();
    window.addEventListener('focus', load);
    document.addEventListener('visibilitychange', load);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      window.removeEventListener('focus', load);
      document.removeEventListener('visibilitychange', load);
    };
  }, [endpoint, refresh]);

  async function retry() {
    setError('');
    setRetrying(true);
    try {
      const response = await fetch(`${endpoint}/retry`, { headers: getApiHeaders(), method: 'POST' });
      if (!response.ok) throw new Error('Unable to retry generation.');
      const { enabled: featureEnabled, data } = await response.json() as PlanStatusResponse;
      setEnabled(featureEnabled !== false);
      setPlan(featureEnabled === false ? undefined : data);
      setRefresh((current) => current + 1);
    } catch {
      setError('Unable to retry generation.');
    } finally {
      setRetrying(false);
    }
  }

  if (enabled === false || (enabled === undefined && !error)) return null;

  return <section aria-label="3D Plan status" className={className}>
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
      <div>
        {showTitle && <h4 className="font-medium">3D Plan</h4>}
        {plan !== undefined && <p role="status" className={showTitle ? 'text-muted-foreground' : undefined}>
          {plan ? statusLabels[plan.status] : 'Awaiting a floor plan'}
        </p>}
        {error && <p role="alert" className="mt-0.5 text-destructive">{error}</p>}
        {plan?.error_code && diagnosticLabels[plan.error_code] && <p className="mt-0.5 text-muted-foreground">
          {diagnosticLabels[plan.error_code]}
        </p>}
      </div>
      {plan?.can_retry && <Button size="sm" variant="outline" disabled={retrying} onClick={() => void retry()}>
        {retrying ? 'Retrying…' : 'Retry generation'}
      </Button>}
      {plan?.status === 'ready' && plan.preview_url === `${path}/preview` && <Plan3dDialog
        key={plan.revision || plan.preview_url} loadHtml={loadPreview} trigger={<Button size="sm" variant="outline">Preview 3D Plan</Button>}
      />}
    </div>
  </section>;
}
