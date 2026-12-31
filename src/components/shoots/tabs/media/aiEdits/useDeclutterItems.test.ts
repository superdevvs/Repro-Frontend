import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { lightboxAiEdits, type EditSourceMode } from '@/services/lightboxAiEdits';
import { useDeclutterItems } from './useDeclutterItems';

const path = '/shoots/12/files/4/ai-edits';
const signature = 'a'.repeat(64);
const token = 'b'.repeat(64);
const pending = { token, status: 'preparing' as const };
const ready = { token, status: 'ready' as const, items: [] };
const networkError = { response: { status: 502 } };
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

function start(sourceKind?: EditSourceMode) {
  const receive = vi.fn();
  return { receive, ...renderHook(() => useDeclutterItems(path, signature, undefined, [4], true, receive, sourceKind)) };
}
function advance(ms: number) {
  return act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}

it('recovers a transient GET and accepts an empty room with a single submission', async () => {
  const read = vi.spyOn(lightboxAiEdits, 'declutterItems')
    .mockResolvedValueOnce(pending).mockRejectedValueOnce(networkError).mockResolvedValueOnce(ready);
  const { result, receive } = start('review');
  await advance(6000);
  expect(read.mock.calls.map(call => call[6])).toEqual(['review', 'review', 'review']);
  expect(read.mock.calls.map(call => call[5])).toEqual([undefined, token, token]);
  expect(receive).toHaveBeenCalledExactlyOnceWith([]);
  expect(result.current.running).toBe(false);
  expect(result.current.error).toBe('');
});

it('pauses a slow job and resumes using its original token until the area editor closes', async () => {
  const read = vi.spyOn(lightboxAiEdits, 'declutterItems').mockResolvedValue(pending);
  const { result, unmount, receive } = start();
  await advance(125000);
  expect(result.current.running).toBe(false);
  expect(result.current.canResume).toBe(true);
  expect(result.current.error).toMatch(/still processing/);
  const attempts = read.mock.calls.length;
  await advance(30000);
  expect(read).toHaveBeenCalledTimes(attempts);
  act(() => result.current.detect());
  await advance(0);
  expect(read.mock.calls.filter(call => !call[5])).toHaveLength(1);
  expect(read.mock.lastCall?.[5]).toBe(token);
  const signal = read.mock.lastCall![4];
  unmount();
  await advance(15000);
  expect(signal.aborted).toBe(true);
  expect(read).toHaveBeenCalledTimes(attempts + 1);
  expect(receive).not.toHaveBeenCalled();
});

it('only resubmits a terminal error on an explicit retry', async () => {
  const message = 'This item selection has expired.';
  const read = vi.spyOn(lightboxAiEdits, 'declutterItems')
    .mockResolvedValueOnce(pending).mockRejectedValueOnce({ response: { status: 410, data: { message } } }).mockResolvedValueOnce(ready);
  const { result } = start();
  await advance(9000);
  expect(result.current.error).toBe(message);
  expect(result.current.canResume).toBe(false);
  expect(read.mock.calls.map(call => call[5])).toEqual([undefined, token]);
  act(() => result.current.detect());
  await advance(0);
  expect(read.mock.calls.map(call => call[5])).toEqual([undefined, token, undefined]);
  expect(result.current.items).toEqual([]);
});
