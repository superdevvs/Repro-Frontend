import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { editWorking, lightboxAiEdits } from '@/services/lightboxAiEdits';
import { normalizeApiError } from '@/services/apiError';
import { EditActivityContext, type ReportJobs } from './useEditActivity';

type StopWatching = (id: number, path: string) => void;

function BackgroundJob({ id, path, stopWatching }: { id: number; path: string; stopWatching: StopWatching }) {
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let failures = 0;
    const read = async () => {
      try {
        const job = await lightboxAiEdits.job(path, id, controller.signal);
        if (controller.signal.aborted) return;
        if (job?.id !== id || !editWorking(job)) { stopWatching(id, path); return; }
        failures = 0;
        timer = setTimeout(read, 4000);
      } catch (error) {
        if (controller.signal.aborted) return;
        const status = normalizeApiError(error).status;
        if ([401, 403, 404, 409, 410, 422].includes(status ?? 0) || ++failures >= 3) {
          stopWatching(id, path);
          return;
        }
        timer = setTimeout(read, 10000);
      }
    };
    void read();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [id, path, stopWatching]);
  return null;
}

/** The current photo already polls its catalog. Only jobs observed on another photo need a status read. */
export function EditActivityScope({ path, children }: { path: string | null; children: ReactNode }) {
  const [jobs, setJobs] = useState(() => new Map<number, string>());
  const [tasks, setTasks] = useState(0);
  const beginTask = useCallback(() => {
    setTasks(count => count + 1);
    return () => setTasks(count => count - 1);
  }, []);
  const stopWatching = useCallback<StopWatching>((id, source) => setJobs(current => {
    if (current.get(id) !== source) return current;
    const next = new Map(current);
    next.delete(id);
    return next;
  }), []);
  const reportJobs = useCallback<ReportJobs>((source, received, replace = false) => {
    setJobs(current => {
      const next = new Map(current);
      if (replace) for (const [id, owner] of current) { if (owner === source) next.delete(id); }
      for (const job of received) {
        if (editWorking(job)) next.set(job.id, source);
        else next.delete(job.id);
      }
      return next.size === current.size && [...next].every(([id, owner]) => current.get(id) === owner) ? current : next;
    });
  }, []);
  const running = tasks > 0 || jobs.size > 0;
  const monitor = useMemo(() => ({ running, beginTask, reportJobs }), [running, beginTask, reportJobs]);
  return <EditActivityContext.Provider value={monitor}>
    {[...jobs].map(([id, source]) => source !== path && <BackgroundJob key={id} id={id} path={source} stopWatching={stopWatching} />)}
    {children}
  </EditActivityContext.Provider>;
}
