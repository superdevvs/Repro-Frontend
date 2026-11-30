import { useCallback, useEffect, useRef, useState } from 'react';
import { mediaEnhancement, type EnhancementState } from '@/services/mediaEnhancement';
import { normalizeApiError } from '@/services/apiError';

export const enhancementInProgress = (state: EnhancementState | null) =>
  ['pending', 'processing', 'applying'].includes(state?.job?.status ?? '');

/** The server owns both the job and its quota. Reopening the file only reads them. */
export function useMediaEnhancement(path: string, stackFileIds?: number[]) {
  const stackQuery = new URLSearchParams(stackFileIds?.map(id => ['stack_file_ids[]', String(id)])).toString();
  const [state, setState] = useState<EnhancementState | null>(null);
  const [error, setError] = useState('');
  const [pendingAction, setPendingAction] = useState(false);
  const [revision, setRevision] = useState(0);
  const actionLock = useRef(false);
  const active = useRef(false);
  const request = useRef<AbortController>();
  const savingJobId = useRef<number | null>(null);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; request.current?.abort(); };
  }, []);

  const refresh = useCallback(() => setRevision(n => n + 1), []);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    request.current = controller;
    async function read() {
      try {
        const jobId = savingJobId.current;
        const query = jobId ? 'job_id=' + jobId : stackQuery;
        const value = await mediaEnhancement.status(query ? path + '?' + query : path, controller.signal);
        if (controller.signal.aborted) return;
        setState(value);
        setError('');
        if (enhancementInProgress(value)) timer = setTimeout(read, 4000);
      } catch (cause) {
        if (controller.signal.aborted) return;
        const failure = normalizeApiError(cause);
        if ([401, 403, 404, 422].includes(failure.status ?? 0)) {
          setState(null);
          setError('');
        } else {
          setError(failure.message);
          timer = setTimeout(read, 10000);
        }
      }
    }
    void read();
    return () => { clearTimeout(timer); controller.abort(); };
  }, [path, stackQuery, revision]);

  const mutate = async (jobToApply?: number) => {
    if (actionLock.current) return;
    actionLock.current = true;
    request.current?.abort();
    setPendingAction(true);
    setError('');
    try {
      const next = jobToApply ? await mediaEnhancement.apply(path, jobToApply) : await mediaEnhancement.start(path, stackFileIds);
      if (!active.current) return;
      if (jobToApply) savingJobId.current = jobToApply;
      setState(next);
    } finally {
      actionLock.current = false;
      if (active.current) { setPendingAction(false); refresh(); }
    }
  };
  return { state, error, pendingAction, mutate, refresh };
}
