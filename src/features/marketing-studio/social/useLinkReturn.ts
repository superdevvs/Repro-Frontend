import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { names, type LinkState } from './studioApi';

type Attempt = { channel: string; count: number; started: number };
type Actions = {
  refresh: () => Promise<LinkState | undefined>;
  reload: () => void;
  cancelled: () => void;
};

function pending(key: string): Attempt | undefined {
  try {
    const attempt: Attempt | null = JSON.parse(localStorage.getItem(key) || 'null');
    if (!attempt || !Object.hasOwn(names, attempt.channel)) return;
    const age = Date.now() - attempt.started;
    if (age >= 0 && age < 15 * 60_000) return attempt;
    localStorage.removeItem(key);
  } catch {
    // Manual refresh remains available when browser storage is restricted.
  }
}

function linked(state: LinkState, attempt: Attempt) {
  return state.accounts.filter(a => a.channel === attempt.channel && !a.disconnectPending).length > attempt.count;
}

// The two tabs have no opener relationship. Store only the timing and expected
// change, never the login URL, a credential or an account ID from the redirect.
export function useLinkReturn(scope: string, actions: Actions) {
  const key = 'social-link:' + scope;
  const latest = useRef(actions);
  useLayoutEffect(() => {
    latest.current = actions;
  });

  const [params, setParams] = useSearchParams();
  const [callback] = useState(() => params.has('provider') ? params.get('isSuccess') : null);
  useEffect(() => {
    if (callback === null || !params.has('isSuccess')) return;
    const clean = new URLSearchParams(params);
    for (const field of ['provider', 'projectId', 'isSuccess', 'accountIds', 'failedAccountIds', 'error'])
      clean.delete(field);
    setParams(clean, { replace: true });
  }, [callback, params, setParams]);

  useEffect(() => {
    let timer: number | undefined;
    let disposed = false;
    let running = false;
    let nextCheck = 0;
    async function sync(retry = false) {
      const attempt = pending(key);
      if (!attempt || disposed || running || Date.now() < nextCheck) return;
      running = true;
      nextCheck = Date.now() + 15000;
      const result = await latest.current.refresh();
      running = false;
      // The redirect may arrive just before the provider lists the new profile.
      if (result && !disposed && !retry && !linked(result, attempt)) {
        timer = window.setTimeout(() => {
          if (pending(key)?.started !== attempt.started) return;
          nextCheck = 0;
          void sync(true);
        }, 2500);
      }
    }
    const resume = () => {
      if (document.visibilityState === 'visible') void sync();
    };
    const changed = (event: StorageEvent) => {
      if (event.key === key && event.newValue === null) latest.current.reload();
    };
    // Defer until the session is mounted, including under StrictMode.
    timer = window.setTimeout(() => {
      if (callback === 'false') {
        localStorage.removeItem(key);
        latest.current.cancelled();
      } else resume();
    }, 0);
    window.addEventListener('focus', resume);
    window.addEventListener('pageshow', resume);
    window.addEventListener('storage', changed);
    document.addEventListener('visibilitychange', resume);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      window.removeEventListener('focus', resume);
      window.removeEventListener('pageshow', resume);
      window.removeEventListener('storage', changed);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [callback, key]);

  return {
    start(channel: string, count: number) {
      try {
        localStorage.setItem(key, JSON.stringify({ channel, count, started: Date.now() }));
      } catch {
        // The user can still finish in the new tab and refresh manually.
      }
    },
    finish(state: LinkState) {
      const attempt = pending(key);
      if (!attempt) return 'Accounts refreshed.';
      if (!linked(state, attempt))
        return 'No new profile yet. Finish linking, then choose Refresh accounts if needed.';
      localStorage.removeItem(key);
      return names[attempt.channel] + ' connected.';
    },
  };
}
