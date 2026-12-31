import { useEffect, useState } from 'react';
import { isAxiosError } from 'axios';
import { normalizeApiError } from '@/services/apiError';
import { lightboxAiEdits, type EditSourceMode } from '@/services/lightboxAiEdits';

export function useSelectionSource(path: string, parent: number | undefined, signature: string | undefined, stack: number[], attempt: number, sourceKind?: EditSourceMode) {
  const [photo, setPhoto] = useState('');
  const [error, setError] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const stackKey = stack.join(',');
  useEffect(() => {
    const controller = new AbortController();
    let url = '';
    let timer: ReturnType<typeof setTimeout>;
    const started = Date.now();
    setPhoto(''); setError(''); setElapsed(0);
    const load = async () => {
      try {
        const blob = parent
          ? await lightboxAiEdits.image(path, parent, 'preview', controller.signal)
          : await lightboxAiEdits.selectionSource(path, signature, stackKey ? stackKey.split(',').map(Number) : [], controller.signal, sourceKind);
        if (controller.signal.aborted) return;
        if (!blob) { setElapsed(Math.floor((Date.now() - started) / 1000)); timer = setTimeout(load, 3500); return; }
        url = URL.createObjectURL(blob); setPhoto(url);
      } catch (cause) {
        if (controller.signal.aborted) return;
        let failure = normalizeApiError(cause);
        if (isAxiosError(cause) && cause.response?.data instanceof Blob) {
          try {
            const data: unknown = JSON.parse(await cause.response.data.text());
            failure = normalizeApiError({ response: { status: cause.response.status, data } });
          } catch { /* Use the HTTP status when a proxy has returned a non-JSON error. */ }
        }
        if (!controller.signal.aborted) setError(failure.message);
      }
    };
    void load();
    return () => { controller.abort(); clearTimeout(timer); if (url) URL.revokeObjectURL(url); };
  }, [path, parent, signature, stackKey, attempt, sourceKind]);
  return { photo, error, elapsed };
}
