const WAIT_FOR_PEER_MS = 1000;

interface VoicePollResult<T> {
  startedAt: number;
  data: T;
}

export async function openVoiceTabPolling<T>(
  scope: string,
  interval: number,
  isCurrent: () => boolean,
  onData: (data: T) => void,
) {
  // Only tabs authenticated with the same session and permissions can share
  // in-memory results. Do not persist call data or put bearer tokens on the wire.
  if (!window.BroadcastChannel || !navigator.locks || !crypto.subtle) return;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(scope));
  if (!isCurrent()) return;

  const name = 'repro-voice-poll-' + Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  const channel = new BroadcastChannel(name);
  const waiters = new Set<(result?: VoicePollResult<T>) => void>();
  let result: VoicePollResult<T> | undefined;
  let closed = false;

  channel.onmessage = ({ data }: MessageEvent<VoicePollResult<T>>) => {
    if (closed || !isCurrent() || typeof data?.startedAt !== 'number') return;
    if (result && result.startedAt >= data.startedAt) return;
    result = data;
    onData(data.data);
    waiters.forEach((notify) => notify(data));
  };

  function recent(after: number) {
    return result && result.startedAt >= after ? result : undefined;
  }

  function waitForPeer(after: number) {
    return new Promise<VoicePollResult<T> | undefined>((resolve) => {
      const notify = (next?: VoicePollResult<T>) => {
        if (next && next.startedAt < after) return;
        window.clearTimeout(timer);
        waiters.delete(notify);
        resolve(next);
      };
      const timer = window.setTimeout(() => notify(), WAIT_FOR_PEER_MS);
      waiters.add(notify);
    });
  }

  return {
    async read(fetch: () => Promise<T>, signal: AbortSignal, force: boolean): Promise<T> {
      const readFromServer = async () => {
        signal.throwIfAborted();
        const startedAt = Date.now();
        const data = await fetch();
        if (!closed && !signal.aborted && isCurrent() && (!result || result.startedAt <= startedAt)) {
          result = { startedAt, data };
          channel.postMessage(result);
        }
        return recent(startedAt)?.data ?? data;
      };

      if (force || closed) return readFromServer();

      // Scope the lock to a request. A hidden or closed tab never owns future
      // polls, and another tab can fetch independently if its peer stalls.
      const after = Date.now() - Math.max(0, interval - 250);
      const cached = recent(after);
      if (cached) return cached.data;

      let requested = false;
      try {
        return await navigator.locks.request(name, { ifAvailable: true }, async (lock) => {
          requested = true;
          const shared = recent(after);
          if (shared) return shared.data;
          if (lock) return readFromServer();
          const peer = await waitForPeer(after);
          if (peer) return peer.data;
          return readFromServer();
        });
      } catch (error) {
        if (requested) throw error;
        return readFromServer();
      }
    },
    close() {
      closed = true;
      channel.close();
      waiters.forEach((notify) => notify());
    },
  };
}
