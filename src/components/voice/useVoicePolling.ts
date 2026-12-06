import { useEffect, useMemo, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/components/auth/AuthProvider';
import { openVoiceTabPolling } from './voiceTabPolling';

interface VoicePollingOptions<T> {
  name: 'voice-browser-config' | 'voice-incoming-offers';
  fetch: (signal: AbortSignal) => Promise<T>;
  enabled: boolean;
  interval: number;
  background?: boolean;
  retry?: false;
}

export function useVoicePolling<T>({ name, fetch, enabled, interval, background, retry }: VoicePollingOptions<T>) {
  const client = useQueryClient();
  const { user, role, session, isAuthenticated, isImpersonating } = useAuth();
  const userId = user?.id;
  const queryKey = useMemo(() => userId == null ? [name] : [name, userId], [name, userId]);
  const scope = enabled && isAuthenticated && !isImpersonating && userId != null && session?.accessToken
    ? JSON.stringify([name, userId, role, session.accessToken])
    : null;
  const activeScope = useRef(scope);
  activeScope.current = scope;

  const transport = useRef<ReturnType<typeof openVoiceTabPolling<T>>>();
  useEffect(() => {
    if (!scope) return;
    let ended = false;
    const opened = openVoiceTabPolling<T>(
      scope,
      interval,
      () => !ended && activeScope.current === scope,
      (data) => { client.setQueryData(queryKey, data); },
    ).catch(() => undefined);
    transport.current = opened;
    return () => {
      ended = true;
      transport.current = undefined;
      void opened.then((channel) => channel?.close());
    };
  }, [client, interval, queryKey, scope]);

  const query = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const channel = await transport.current;
      signal.throwIfAborted();
      const force = client.getQueryState(queryKey)?.isInvalidated === true;
      return channel ? channel.read(() => fetch(signal), signal, force) : fetch(signal);
    },
    enabled,
    refetchInterval: interval,
    refetchIntervalInBackground: background,
    ...(retry === false ? { retry } : {}),
  });

  return {
    query,
    refresh: () => client.invalidateQueries({ queryKey, exact: true, refetchType: 'none' }).then(() => query.refetch()),
  };
}
