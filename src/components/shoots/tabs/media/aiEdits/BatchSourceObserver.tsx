import { useEffect } from 'react';
import { lightboxAiEdits } from '@/services/lightboxAiEdits';
import { normalizeApiError } from '@/services/apiError';
import type { BatchSource } from './batchEditPlan';

export function BatchSourceObserver({ id, version, path, stack, revision, onSource }: {
  id: string; version?: number | null; path: string; stack: string; revision: number;
  onSource: (id: string, source: BatchSource) => void;
}) {
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function read() {
      try {
        const catalog = await lightboxAiEdits.catalog(path, undefined, stack ? stack.split(',').map(Number) : [], controller.signal);
        if (controller.signal.aborted) return;
        onSource(id, { catalog });
        if (['pending','queued','classifying','processing','detecting'].includes(catalog.scene.status)) timer = setTimeout(read, 4000);
      } catch (error) {
        if (controller.signal.aborted) return;
        onSource(id, { error: normalizeApiError(error).message });
      }
    }
    void read();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [id, version, path, stack, revision, onSource]);
  return null;
}
