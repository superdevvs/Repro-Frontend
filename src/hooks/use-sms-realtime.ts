import { retainPrivateChannel } from '@/realtime/retainPrivateChannel';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { SmsMessageDetail, SmsThreadSummary } from '@/types/messaging';
import { getEchoClient, getEchoClientGeneration, isRealtimeEnabled, subscribeEchoClientChanges } from '@/realtime/echoClient';

type SmsRealtimeOptions = {
  enabled?: boolean;
  threadId?: string | null;
  includeSystem?: boolean;
  personalOnly?: boolean;
  userId?: string | number;
  onMessage?: (message: SmsMessageDetail) => void;
  onThreadUpdated?: (thread: SmsThreadSummary) => void;
};

type SmsEchoClient = NonNullable<Awaited<ReturnType<typeof getEchoClient>>>;
type SmsEchoChannel = ReturnType<SmsEchoClient['private']>;

export const useSmsRealtime = ({ enabled = true, threadId, includeSystem = false, personalOnly = false, userId, onMessage, onThreadUpdated }: SmsRealtimeOptions) => {
  const generation = useSyncExternalStore(subscribeEchoClientChanges, getEchoClientGeneration, getEchoClientGeneration);
  const callbacks = useRef({ onMessage, onThreadUpdated });
  useEffect(() => { callbacks.current = { onMessage, onThreadUpdated }; }, [onMessage, onThreadUpdated]);
  useEffect(() => {
    let isMounted = true;
    const removeListeners: Array<() => void> = [];
    const releaseChannels: Array<() => void> = [];

    const listen = <Event,>(channel: SmsEchoChannel, eventName: string, handler: (event: Event) => void) => {
      channel.listen(eventName, handler);
      removeListeners.push(() => channel.stopListening(eventName, handler));
    };

    const channelFor = (echo: SmsEchoClient, name: string) => {
      const subscription = retainPrivateChannel(echo, name);
      releaseChannels.push(subscription.release);
      return subscription.channel;
    };

    const bindHandlers = async () => {
      if (!enabled || !isRealtimeEnabled()) return;
      const echo = await getEchoClient();
      if (!echo || !isMounted) return;

      const listNames = personalOnly ? (userId ? [`sms.user.${userId}`] : []) : ['sms.thread-list'];
      for (const name of [...listNames, ...(includeSystem ? ['sms.system-thread-list'] : [])]) {
        const listChannel = channelFor(echo, name);
        listen(listChannel, '.SmsThreadUpdated', (event: { thread: SmsThreadSummary }) => {
          callbacks.current.onThreadUpdated?.(event.thread);
        });
        listen(listChannel, '.SmsMessageReceived', (event: { message: SmsMessageDetail; threadId: string }) => {
          if (!threadId || event.threadId !== String(threadId)) {
            callbacks.current.onThreadUpdated?.({ id: event.threadId } as SmsThreadSummary);
          }
        });
        listen(listChannel, '.SmsMessageSent', (event: { message: SmsMessageDetail; threadId: string }) => {
          if (!threadId || event.threadId !== String(threadId)) {
            callbacks.current.onThreadUpdated?.({ id: event.threadId } as SmsThreadSummary);
          }
        });
      }

      if (threadId) {
        const threadChannel = channelFor(echo, `sms.thread.${threadId}`);
        listen(threadChannel, '.SmsMessageReceived', (event: { message: SmsMessageDetail }) => {
          callbacks.current.onMessage?.(event.message);
        });
        listen(threadChannel, '.SmsMessageSent', (event: { message: SmsMessageDetail }) => {
          callbacks.current.onMessage?.(event.message);
        });
      }
    };

    bindHandlers();

    return () => {
      isMounted = false;
      removeListeners.forEach(remove => remove());
      releaseChannels.forEach(release => release());
    };
  }, [enabled, threadId, includeSystem, personalOnly, userId, generation]);
};

