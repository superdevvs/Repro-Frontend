import { useEffect } from 'react';
import { lightboxAiEdits, sceneWorking, type EditSourceMode } from '@/services/lightboxAiEdits';
import { normalizeApiError } from '@/services/apiError';
import type { BatchSource } from './batchEditPlan';
import { useEditActivity } from './useEditActivity';

export function BatchSourceObserver({ id, version, path, stack, revision, onSource, mode }: {
  id: string; version?: number | null; path: string; stack: string; revision: number; mode?: EditSourceMode;
  onSource: (id: string, source: BatchSource) => void;
}) {
  const reportJobs = useEditActivity()?.reportJobs;
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function read() {
      try {
        const catalog = await lightboxAiEdits.catalog(path, undefined, stack ? stack.split(',').map(Number) : [], controller.signal, mode);
        if (controller.signal.aborted) return;
        onSource(id, { catalog });
        reportJobs?.(path, catalog.jobs);
        if (sceneWorking(catalog.scene)) timer = setTimeout(read, 4000);
      } catch (error) {
        if (controller.signal.aborted) return;
        onSource(id, { error: normalizeApiError(error).message });
      }
    }
    void read();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [id, version, path, stack, revision, onSource, reportJobs, mode]);
  return null;
}
