import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useSignedMediaPreviewRenewal } from './useSignedMediaPreviewRenewal';
import { requestSignedMediaPreviewRefresh } from '@/utils/signedMediaPreview';
import type { MediaFile } from './useShootFiles';

const start = Date.parse('2026-12-01T02:00:00Z');
const preview = (expires: number, viewer = '2479', shoot = '6022') =>
  `/api/public/shoot-media/curation-preview/${shoot}/264253/${viewer}?expires=${expires / 1000}&signature=authorized`;
const photo = (url: string): MediaFile => ({ id: '264253', filename: 'hidden.jpg', url, web_url: url, thumb: url });
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(start); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });
const flush = async () => { await act(async () => { await Promise.resolve(); }); };

it('renews a delivered client gallery before its signed previews expire and renews the next generation', async () => {
  const refresh = vi.fn().mockResolvedValue(undefined);
  const { rerender } = renderHook(({ url }) => useSignedMediaPreviewRenewal([photo(url)], '6022', 'client2479', true, refresh),
    { initialProps: { url: preview(start + 900_000) } });
  await act(async () => vi.advanceTimersByTimeAsync(839_999));
  expect(refresh).not.toHaveBeenCalled();
  await act(async () => vi.advanceTimersByTimeAsync(1));
  expect(refresh).toHaveBeenCalledTimes(1);
  rerender({ url: preview(Date.now() + 900_000) });
  await act(async () => vi.advanceTimersByTimeAsync(840_000));
  expect(refresh).toHaveBeenCalledTimes(2);
});

it('coalesces many failed thumbnails and focus into one refresh, without retrying an unchanged failed response', async () => {
  const refresh = vi.fn().mockRejectedValue(new Error('access revoked'));
  const url = preview(start + 900_000);
  renderHook(() => useSignedMediaPreviewRenewal([photo(url)], '6022', 'rep1082', true, refresh));
  act(() => { for (let count = 0; count < 10; count++) requestSignedMediaPreviewRefresh(url); });
  await flush();
  expect(refresh).toHaveBeenCalledTimes(1);
  act(() => { requestSignedMediaPreviewRefresh(url); window.dispatchEvent(new Event('focus')); });
  await flush();
  expect(refresh).toHaveBeenCalledTimes(1);
  await act(async () => vi.advanceTimersByTimeAsync(2_000_000));
  // One scheduled expiry check is allowed; there is no timer/rejection retry loop.
  expect(refresh).toHaveBeenCalledTimes(2);
  await act(async () => vi.advanceTimersByTimeAsync(2_000_000));
  expect(refresh).toHaveBeenCalledTimes(2);
});

it('renews on focus after sleep even when the expiration timer has not run', async () => {
  const refresh = vi.fn().mockResolvedValue(undefined);
  renderHook(() => useSignedMediaPreviewRenewal([photo(preview(start + 900_000))], '6022', 'client2479', true, refresh));
  vi.setSystemTime(start + 1_000_000);
  act(() => window.dispatchEvent(new Event('focus')));
  await flush();
  expect(refresh).toHaveBeenCalledTimes(1);
  act(() => document.dispatchEvent(new Event('visibilitychange')));
  await flush();
  expect(refresh).toHaveBeenCalledTimes(1);
});

it('preserves scheduled renewal when a failed image refresh overlaps its cooldown', async () => {
  const refresh = vi.fn().mockRejectedValue(new Error('temporary network failure'));
  const url = preview(start + 900_000);
  renderHook(() => useSignedMediaPreviewRenewal([photo(url)], '6022', 'client2479', true, refresh));
  await act(async () => vi.advanceTimersByTimeAsync(835_000));
  act(() => requestSignedMediaPreviewRefresh(url));
  await flush();
  expect(refresh).toHaveBeenCalledTimes(1);
  await act(async () => vi.advanceTimersByTimeAsync(5_000));
  expect(refresh).toHaveBeenCalledTimes(1);
  await act(async () => vi.advanceTimersByTimeAsync(55_000));
  expect(refresh).toHaveBeenCalledTimes(2);
  await act(async () => vi.advanceTimersByTimeAsync(900_000));
  expect(refresh).toHaveBeenCalledTimes(2);
});

it('ignores ordinary failures, foreign origins, other shoots, and old account URLs after impersonation changes', async () => {
  const refresh = vi.fn().mockResolvedValue(undefined);
  const oldUrl = preview(start + 900_000);
  const newUrl = preview(start + 900_000, '1082');
  const { rerender, unmount } = renderHook(({ url, scope }) => useSignedMediaPreviewRenewal([photo(url)], '6022', scope, true, refresh),
    { initialProps: { url: oldUrl, scope: 'client2479' } });
  act(() => {
    expect(requestSignedMediaPreviewRefresh('/storage/missing.jpg')).toBe(false);
    expect(requestSignedMediaPreviewRefresh(`https://untrusted.example${oldUrl}`)).toBe(false);
    requestSignedMediaPreviewRefresh(preview(start + 900_000, '2479', '6023'));
  });
  await flush();
  expect(refresh).not.toHaveBeenCalled();
  rerender({ url: newUrl, scope: 'rep1082' });
  act(() => requestSignedMediaPreviewRefresh(oldUrl));
  await flush();
  expect(refresh).not.toHaveBeenCalled();
  act(() => requestSignedMediaPreviewRefresh(newUrl));
  await flush();
  expect(refresh).toHaveBeenCalledTimes(1);
  unmount();
  await act(async () => vi.advanceTimersByTimeAsync(900_000));
  act(() => requestSignedMediaPreviewRefresh(newUrl));
  await flush();
  expect(refresh).toHaveBeenCalledTimes(1);
});

it('does not attach renewal while the media query is disabled', async () => {
  const refresh = vi.fn().mockResolvedValue(undefined);
  const url = preview(start - 1000);
  renderHook(() => useSignedMediaPreviewRenewal([photo(url)], '6022', 'client2479', false, refresh));
  act(() => requestSignedMediaPreviewRefresh(url));
  await act(async () => vi.advanceTimersByTimeAsync(1_000_000));
  expect(refresh).not.toHaveBeenCalled();
});
