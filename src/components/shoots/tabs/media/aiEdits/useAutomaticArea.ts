import { useEffect, useState } from 'react';
import { lightboxAiEdits, type AreaTool, type EditSourceMode } from '@/services/lightboxAiEdits';
import { normalizeApiError } from '@/services/apiError';

export function useAutomaticArea(path: string, tool: AreaTool | undefined, signature: string | undefined, parent: number | undefined, stack: number[], saved?: string, sourceKind?: EditSourceMode) {
  const [request, setRequest] = useState<{ saved?: string } | null>(saved ? { saved } : null);
  const [result, setResult] = useState<{ token: string; url: string }>();
  const [error, setError] = useState('');
  const stackKey = stack.join(',');
  useEffect(() => {
    setResult(undefined); setError('');
    if (!request || !tool || !signature) return;
    const controller = new AbortController();
    const ids = stackKey ? stackKey.split(',').map(Number) : [];
    let timer: ReturnType<typeof setTimeout>;
    let url = '';
    const load = async () => {
      const token = request.saved ?? await lightboxAiEdits.startMask(path, tool, signature, parent, ids, controller.signal, sourceKind);
      const poll = async () => {
        const blob = await lightboxAiEdits.mask(path, tool, signature, parent, ids, token, controller.signal, sourceKind);
        if (controller.signal.aborted) return;
        if (!blob) { timer = setTimeout(() => { void poll().catch(fail); }, 3500); return; }
        url = URL.createObjectURL(blob);
        setResult({ token, url });
      };
      if (!controller.signal.aborted) await poll();
    };
    const fail = (cause: unknown) => {
      if (!controller.signal.aborted) setError(normalizeApiError(cause).status === 429
        ? 'Selection is currently limited. Check your preview balance or try again shortly.'
        : 'Automatic selection is unavailable. Mark the area manually or check again.');
    };
    void load().catch(fail);
    return () => { controller.abort(); clearTimeout(timer); if (url) URL.revokeObjectURL(url); };
  }, [path, tool, signature, parent, stackKey, request, sourceKind]);
  return { result, error, loading: Boolean(request && !error && !result), detect: () => setRequest({}), clear: () => setRequest(null) };
}
