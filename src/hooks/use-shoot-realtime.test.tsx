import { renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useShootRealtime } from './use-shoot-realtime';

const socket = vi.hoisted(() => {
  const channel = { listen: vi.fn(), stopListening: vi.fn() };
  return { channel, client: { private: vi.fn(() => channel), leaveChannel: vi.fn() } };
});
vi.mock('@/realtime/echoClient', () => ({
  isRealtimeEnabled: () => true,
  getEchoClient: async () => socket.client,
}));

it('invalidates the open shoot on publish and keeps listening after its overview closes', async () => {
  const refresh = vi.fn();
  const report = vi.fn();
  const gallery = renderHook(() => useShootRealtime({ shootId: 41, onGalleryChanged: refresh }));
  const overview = renderHook(() => useShootRealtime({ shootId: 41, onActivity: report }));
  await waitFor(() => expect(socket.channel.listen).toHaveBeenCalledTimes(2));
  expect(socket.client.private).toHaveBeenCalledExactlyOnceWith('shoot.41');
  const [, notify] = socket.channel.listen.mock.calls.find(([event]) => event === '.ShootGalleryChanged')!;
  notify({ shootId: 99 });
  expect(refresh).not.toHaveBeenCalled();
  overview.unmount();
  expect(socket.client.leaveChannel).not.toHaveBeenCalled();
  notify({ shootId: 41 });
  expect(refresh).toHaveBeenCalledExactlyOnceWith(41);
  gallery.unmount();
  expect(socket.channel.stopListening).toHaveBeenCalledWith('.ShootGalleryChanged', notify);
  expect(socket.client.leaveChannel).toHaveBeenCalledExactlyOnceWith('private-shoot.41');
});
