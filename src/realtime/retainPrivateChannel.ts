import type { getEchoClient } from './echoClient';

type EchoClient = NonNullable<Awaited<ReturnType<typeof getEchoClient>>>;
type EchoChannel = ReturnType<EchoClient['private']>;

const sharedChannels = new WeakMap<EchoClient, Map<string, { channel: EchoChannel; consumers: number }>>();

export const retainPrivateChannel = (echo: EchoClient, name: string) => {
  let channels = sharedChannels.get(echo);
  if (!channels) {
    channels = new Map();
    sharedChannels.set(echo, channels);
  }
  let record = channels.get(name);
  if (!record) {
    record = { channel: echo.private(name), consumers: 0 };
    channels.set(name, record);
  }
  record.consumers += 1;
  let released = false;
  return {
    channel: record.channel,
    release: () => {
      if (released) return;
      released = true;
      record.consumers -= 1;
      if (record.consumers === 0) {
        // Echo caches private channels. Leaving removes that cache entry so
        // the next mount can subscribe again instead of reusing a dead channel.
        echo.leaveChannel(`private-${name}`);
        channels.delete(name);
      }
    },
  };
};
