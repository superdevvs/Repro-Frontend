import { useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from '@/config/env';
import { getApiHeaders } from '@/services/api';

const POLL_DELAY = 2_000;
const PREVIEW_TIMEOUT = 10 * 60_000;
export const MAX_WALKTHROUGH_PHOTOS = 240;

type WalkthroughResponse = {
  id: string;
  status: 'queued' | 'processing' | 'ready' | 'failed' | 'stale';
  file_ids?: number[];
  message?: string;
};

type WalkthroughSession = { scope: string } & (
  | { phase: 'preparing' }
  | { phase: 'ready' | 'applying' | 'applied'; id: string; order: string[]; error?: string; noticeDismissed?: boolean }
  | { phase: 'error'; message: string }
);

const STALE_MESSAGE = 'The photos or order changed. Run Auto (Walkthrough) again.';

class WalkthroughRequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function request<T>(path: string, signal: AbortSignal, fallback: string, fileIds?: string[]) {
  const response = await fetch(path, {
    signal,
    headers: getApiHeaders(),
    ...(fileIds ? { method: 'POST', body: JSON.stringify({ file_ids: fileIds.map(Number) }) } : {}),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new WalkthroughRequestError(body?.message || fallback, response.status);
  return body as T;
}

function waitForPoll(signal: AbortSignal, delay: number) {
  return new Promise<void>(resolve => {
    const finish = () => {
      window.clearTimeout(timeout);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const timeout = window.setTimeout(finish, delay);
    signal.addEventListener('abort', finish, { once: true });
  });
}

function isPermutation(order: string[], original: string[]) {
  const ids = new Set(order);
  return order.length === original.length && ids.size === original.length && original.every(id => ids.has(id));
}

export function useWalkthroughOrder(shootId: string | number, scope: string, photoIds: string[], onApplied: () => void) {
  const [session, setSession] = useState<WalkthroughSession>();
  const activeRequest = useRef<{ controller: AbortController; kind: 'preview' | 'apply'; scope: string }>();
  const mounted = useRef(true);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const current = session?.scope === scope ? session : undefined;
  const path = `${API_BASE_URL}/api/shoots/${shootId}/files/walkthrough-order`;

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => () => {
    if (activeRequest.current?.kind === 'preview' && activeRequest.current.scope === scope) {
      activeRequest.current.controller.abort();
      activeRequest.current = undefined;
    }
    setSession(previous => previous?.scope === scope ? undefined : previous);
  }, [scope]);

  const cancel = () => {
    if (activeRequest.current?.kind === 'apply') return;
    activeRequest.current?.controller.abort();
    activeRequest.current = undefined;
    setSession(undefined);
  };

  const dismiss = () => {
    if (current?.phase === 'applied') setSession({ ...current, noticeDismissed: true });
    else cancel();
  };

  const start = async () => {
    if (activeRequest.current || scopeRef.current !== scope || photoIds.length < 2) return;
    if (photoIds.length > MAX_WALKTHROUGH_PHOTOS) {
      setSession({ phase: 'error', scope, message: `Auto can arrange up to ${MAX_WALKTHROUGH_PHOTOS} photos at a time.` });
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    const isCurrent = () => mounted.current && !signal.aborted && scopeRef.current === scope;
    activeRequest.current = { controller, kind: 'preview', scope };
    setSession({ phase: 'preparing', scope });
    const fallback = 'Could not prepare a walkthrough order. Try again.';
    try {
      const deadline = Date.now() + PREVIEW_TIMEOUT;
      let job = await request<WalkthroughResponse>(path, signal, fallback, photoIds);
      const jobId = job?.id;
      if (!jobId) throw new Error(fallback);
      while (isCurrent() && (job.status === 'queued' || job.status === 'processing') && Date.now() < deadline) {
        await waitForPoll(signal, deadline - Date.now() < PREVIEW_TIMEOUT - 30_000 ? 5_000 : POLL_DELAY);
        if (!isCurrent()) return;
        job = await request<WalkthroughResponse>(`${path}/${encodeURIComponent(jobId)}`, signal, fallback);
        if (job?.id !== jobId) throw new Error(fallback);
      }
      if (!isCurrent()) return;
      if (job.status === 'stale') throw new Error(STALE_MESSAGE);
      const order = job.file_ids?.map(String);
      if (job.status !== 'ready' || !order || !isPermutation(order, photoIds)) throw new Error(job.message || fallback);
      setSession({ phase: 'ready', id: jobId, order, scope });
    } catch (error) {
      if (isCurrent()) setSession({ phase: 'error', scope, message: error instanceof Error ? error.message : fallback });
    } finally {
      if (activeRequest.current?.controller === controller) activeRequest.current = undefined;
    }
  };

  const changeOrder = (order: string[]) => {
    if (current?.phase === 'ready' && isPermutation(order, current.order)) setSession({ ...current, order });
  };

  const apply = async () => {
    if (current?.phase !== 'ready' || activeRequest.current || scopeRef.current !== scope) return;
    const controller = new AbortController();
    const { signal } = controller;
    const isCurrent = () => mounted.current && scopeRef.current === scope
      && activeRequest.current?.controller === controller;
    activeRequest.current = { controller, kind: 'apply', scope };
    setSession({ ...current, phase: 'applying', error: undefined });
    const fallback = 'Could not save the walkthrough order. Try again.';
    try {
      await request<unknown>(`${path}/${encodeURIComponent(current.id)}/apply`, signal, fallback, current.order);
      onApplied();
      if (isCurrent()) setSession({ ...current, phase: 'applied', error: undefined });
    } catch (error) {
      if (!isCurrent()) return;
      if (error instanceof WalkthroughRequestError && error.status === 409) {
        onApplied();
        setSession({ phase: 'error', scope, message: STALE_MESSAGE });
      } else {
        setSession({ ...current, error: error instanceof Error ? error.message : fallback });
      }
    } finally {
      if (activeRequest.current?.controller === controller) activeRequest.current = undefined;
    }
  };

  return { session: current, start, cancel, dismiss, changeOrder, apply };
}
