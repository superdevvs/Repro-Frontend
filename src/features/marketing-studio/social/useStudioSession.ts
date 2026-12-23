import { canOpenMarketing } from '@/utils/listingStudio';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { getStoredAuthToken } from '@/utils/authToken';

export const sessionChanged = 'Your sign-in changed. Reopen Social Media Studio to continue.';

// The shared HTTP client reads credentials from storage at request time. Bind work to
// the client that opened this view, including when another tab changes the login.
function bindClient(scope: string) {
  const token = getStoredAuthToken();
  return () => {
    try {
      const user = JSON.parse(localStorage.getItem('user') || 'null');
      return (
        !!token &&
        getStoredAuthToken() === token &&
        !localStorage.getItem('originalUser') &&
        String(user?.id) === scope &&
        canOpenMarketing(user.role, false, user.isActive)
      );
    } catch {
      return false;
    }
  };
}

// The owner is keyed by scope. Unmounting cancels the work even if a new owner
// immediately mounts for the same user. A canceled session never becomes current again.
export function useStudioSession(scope: string) {
  const [matches] = useState(() => bindClient(scope));
  const [expired, expire] = useState(false);
  const lifetime = useRef<AbortController>();
  const current = useCallback(() => {
    const controller = lifetime.current;
    if (!controller || controller.signal.aborted) return false;
    if (matches()) return true;
    controller.abort();
    expire(true);
    return false;
  }, [matches]);
  useLayoutEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    current();
    window.addEventListener('storage', current);
    window.addEventListener('focus', current);
    return () => {
      window.removeEventListener('storage', current);
      window.removeEventListener('focus', current);
      controller.abort();
    };
  }, [current]);
  const check = useCallback(() => {
    if (!current()) throw Error(sessionChanged);
    return lifetime.current!.signal;
  }, [current]);
  const run = useCallback(
    async <T>(request: (signal: AbortSignal) => Promise<T>) => {
      const signal = check();
      const result = await request(signal);
      signal.throwIfAborted();
      check();
      return result;
    },
    [check],
  );
  return { current, check, run, expired };
}
