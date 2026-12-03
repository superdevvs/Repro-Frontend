import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useWalkthroughOrder } from './useWalkthroughOrder';

afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('walkthrough proposal requests', () => {
  it('polls after enqueue, then cancels the preview without an apply request', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockResolvedValueOnce(Response.json({ id: 'proposal', status: 'queued' }, { status: 202 }))
      .mockResolvedValueOnce(Response.json({ id: 'proposal', status: 'processing' }))
      .mockResolvedValueOnce(Response.json({ id: 'proposal', status: 'ready', file_ids: [2, 1] }));
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useWalkthroughOrder('9', 'unit-A', ['1', '2'], vi.fn()));
    act(() => { void result.current.start(); });
    expect(result.current.session?.phase).toBe('preparing');
    await act(() => vi.advanceTimersByTimeAsync(4000));
    expect(result.current.session).toMatchObject({ phase: 'ready', order: ['2', '1'] });
    act(() => result.current.cancel());
    expect(result.current.session).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls.slice(1).map(([url]) => url)).toEqual([
      expect.stringMatching(/\/walkthrough-order\/proposal$/),
      expect.stringMatching(/\/walkthrough-order\/proposal$/),
    ]);
  });

  it('rejects a late result when the unit or eligible file set changes', async () => {
    let finish!: (response: Response) => void;
    const fetchMock = vi.fn(() => new Promise<Response>(resolve => { finish = resolve; }));
    vi.stubGlobal('fetch', fetchMock);
    const { result, rerender } = renderHook(({ scope }) => useWalkthroughOrder('9', scope, ['1', '2'], vi.fn()),
      { initialProps: { scope: 'unit-A' } });
    act(() => { void result.current.start(); });
    rerender({ scope: 'unit-B' });
    await act(async () => finish(Response.json({ id: 'proposal', status: 'ready', file_ids: [2, 1] })));
    expect(result.current.session).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('discards a stale proposal and refreshes after a conflicting apply', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(Response.json({ id: 'proposal', status: 'ready', file_ids: [2, 1] }))
      .mockResolvedValueOnce(Response.json({ message: 'reordered elsewhere' }, { status: 409 }));
    vi.stubGlobal('fetch', fetchMock);
    const refresh = vi.fn();
    const { result } = renderHook(() => useWalkthroughOrder('9', 'unit-A', ['1', '2'], refresh));
    await act(() => result.current.start());
    await act(() => result.current.apply());
    expect(result.current.session).toMatchObject({ phase: 'error', message: expect.stringContaining('changed') });
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('refreshes the original shoot when an already-submitted apply completes after a scope change', async () => {
    let finish!: (response: Response) => void;
    const fetchMock = vi.fn().mockResolvedValueOnce(Response.json({ id: 'proposal', status: 'ready', file_ids: [2, 1] }))
      .mockImplementationOnce(() => new Promise<Response>(resolve => { finish = resolve; }));
    vi.stubGlobal('fetch', fetchMock);
    const refresh = vi.fn();
    const { result, rerender } = renderHook(({ shootId, scope }) => useWalkthroughOrder(shootId, scope, ['1', '2'], () => refresh(shootId)),
      { initialProps: { shootId: '9', scope: 'unit-A' } });
    await act(() => result.current.start());
    act(() => { void result.current.apply(); });
    expect(result.current.session?.phase).toBe('applying');
    rerender({ shootId: '10', scope: 'unit-B' });
    await act(async () => finish(Response.json({ media_order_version: 2 })));
    expect(refresh).toHaveBeenCalledExactlyOnceWith('9');
    expect(result.current.session).toBeUndefined();
  });

  it('only accepts results that contain every requested file once', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ id: 'proposal', status: 'ready', file_ids: [2, 2] })));
    const { result } = renderHook(() => useWalkthroughOrder('9', 'unit-A', ['1', '2'], vi.fn()));
    await act(() => result.current.start());
    expect(result.current.session?.phase).toBe('error');
  });
});
