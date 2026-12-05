import React from 'react';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { registerEditorDashboardQueueRefresh } from '@/features/dashboard/editorDashboardQueueCache';
import { triggerShootListRefresh } from '@/realtime/realtimeRefreshBus';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEditorDashboardQueue } from './useEditorDashboardQueue';

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/services/api', () => ({ apiClient: { get: mocks.get } }));

const record = (id: number, status = 'editing') => ({
  id, status, workflow_status: status, scheduled_date: '2026-08-01', address: `Property ${id}`,
});
const createClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
const wrapClient = (client: QueryClient) => ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={createClient()}>{children}</QueryClientProvider>
);

beforeEach(() => { mocks.get.mockReset(); });
afterEach(cleanup);

describe('editor dashboard operational pagination', () => {
  it('publishes the active queue without waiting for delivered history', async () => {
    let finishHistory!: (value: unknown) => void;
    const history = new Promise(resolve => { finishHistory = resolve; });
    mocks.get.mockImplementation(async (_path, { params }) => params.tab === 'delivered' ? history : ({ data: {
      data: [record(1)], meta: { last_page: 1 },
    } }));
    const { result } = renderHook(() => useEditorDashboardQueue(7, true), { wrapper });
    await waitFor(() => expect(result.current.upcomingShoots.map(shoot => shoot.id)).toEqual(['1']));
    expect(result.current.isDeliveredLoading).toBe(true);
    expect(mocks.get.mock.calls.every(([, { params }]) => params.view === 'card' && params.include_filters === 'false' && params.per_page === 50)).toBe(true);
    await act(async () => finishHistory({ data: { data: [record(2, 'delivered')], meta: { last_page: 1 } } }));
    await waitFor(() => expect(result.current.deliveredShoots.map(shoot => shoot.id)).toEqual(['2']));
  });

  it('reuses recent cards on a remount or focus change and honors explicit refresh', async () => {
    const client = createClient();
    const queryWrapper = wrapClient(client);
    mocks.get.mockResolvedValue({ data: { data: [record(1)] } });
    const first = renderHook(() => useEditorDashboardQueue(7, true), { wrapper: queryWrapper });
    await waitFor(() => expect(first.result.current.isLoading).toBe(false));
    first.unmount();

    const next = renderHook(() => useEditorDashboardQueue(7, true), { wrapper: queryWrapper });
    expect(next.result.current.upcomingShoots.map(shoot => shoot.id)).toEqual(['1']);
    expect(next.result.current.isLoading).toBe(false);
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    focusManager.setFocused(undefined);
    expect(mocks.get).toHaveBeenCalledTimes(2);

    mocks.get.mockResolvedValue({ data: { data: [record(2)] } });
    await act(async () => { await next.result.current.refetch(); });
    await waitFor(() => expect(next.result.current.upcomingShoots.map(shoot => shoot.id)).toEqual(['2']));
    expect(mocks.get).toHaveBeenCalledTimes(4);
  });

  it('restarts in-flight queue requests when a shoot mutation or realtime change arrives', async () => {
    const client = createClient();
    const unregister = registerEditorDashboardQueueRefresh(client);
    const firstResponses = new Promise(() => {});
    mocks.get.mockImplementation(() => firstResponses);
    try {
      const { result } = renderHook(() => useEditorDashboardQueue(7, true), { wrapper: wrapClient(client) });
      await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(2));
      const firstSignals = mocks.get.mock.calls.map(([, config]) => config.signal as AbortSignal);
      mocks.get.mockImplementation(async (_path, { params }) => ({ data: {
        data: params.tab === 'completed' ? [record(9)] : [record(10, 'delivered')],
      } }));

      act(() => triggerShootListRefresh());
      await waitFor(() => expect(result.current.upcomingShoots.map(shoot => shoot.id)).toEqual(['9']));
      expect(result.current.deliveredShoots.map(shoot => shoot.id)).toEqual(['10']);
      expect(mocks.get).toHaveBeenCalledTimes(4);
      expect(firstSignals.every(signal => signal.aborted)).toBe(true);
    } finally {
      unregister();
    }
  });

  it('carries authorized standing instructions from the shoot list to the editor card', async () => {
    const standing = {
      hidden: false, frozen: false,
      notes: [{ id: 7, scope: 'brokerage', client_id: null, company_match: 'Weichert', label: 'Weichert brokerage', content: 'Green the front lawn.', updated_at: null }],
    };
    mocks.get.mockImplementation(async (_path, { params }) => ({ data: {
      data: params.tab === 'completed' ? [{ ...record(1), standing_editor_notes: standing }] : [],
      meta: { last_page: 1 },
    } }));
    const { result } = renderHook(() => useEditorDashboardQueue(7, true), { wrapper });
    await waitFor(() => expect(result.current.upcomingSummaries[0]?.standingEditorNotes).toEqual(standing));
  });

  it('loads all active pages and only the first delivered page', async () => {
    mocks.get.mockImplementation(async (_path, { params }) => ({ data: {
      data: params.tab === 'completed' ? [record(params.page), record(1)] : [record(200, 'delivered')],
      meta: { last_page: params.tab === 'completed' ? 3 : 20 },
    } }));
    const { result } = renderHook(() => useEditorDashboardQueue(7, true), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.upcomingShoots.map(shoot => shoot.id)).toEqual(['1', '2', '3']);
    expect(result.current.deliveredShoots.map(shoot => shoot.id)).toEqual(['200']);
    expect(mocks.get.mock.calls.filter(([, config]) => config.params.tab === 'delivered')).toHaveLength(1);
    expect(mocks.get.mock.calls.every(([, config]) => config.signal instanceof AbortSignal)).toBe(true);
  });

  it('does not publish an incomplete active queue after a later page fails', async () => {
    mocks.get.mockImplementation(async (_path, { params }) => {
      if (params.tab === 'completed' && params.page === 2) throw new Error('Network failed');
      return { data: { data: [record(1)], meta: { last_page: 2 } } };
    });
    const { result } = renderHook(() => useEditorDashboardQueue(7, true), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.upcomingShoots).toEqual([]);
  });

  it('keeps ready work in the active queue without duplicating it as delivered', async () => {
    mocks.get.mockResolvedValue({ data: { data: [record(42, 'ready')], meta: { last_page: 1 } } });
    const { result } = renderHook(() => useEditorDashboardQueue(7, true), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.upcomingShoots.map(shoot => shoot.id)).toEqual(['42']);
    expect(result.current.deliveredShoots).toEqual([]);
  });

  it('retains globally delivered work only for the current editor unfinished media lane', async () => {
    const delivered = (id: number, editorId: number, ready: boolean) => ({
      ...record(id, 'delivered'), editor_assignments: [{ lane: 'video', editor_id: editorId, ready }],
    });
    mocks.get.mockResolvedValue({ data: {
      data: [delivered(1, 7, false), delivered(2, 7, true), delivered(3, 8, false)], meta: { last_page: 1 },
    } });
    const { result } = renderHook(() => useEditorDashboardQueue(7, true), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.upcomingSummaries.map(shoot => [shoot.id, shoot.hasPendingEditorWork])).toEqual([[1, true]]);
    expect(result.current.deliveredShoots.map(shoot => shoot.id)).toEqual(['2', '3']);
    expect(mocks.get.mock.calls.find(([, config]) => config.params.tab === 'completed')?.[1].params.dashboard_open).toBe(true);
  });

  it('does not fetch for a disabled role', async () => {
    const { result } = renderHook(() => useEditorDashboardQueue(7, false), { wrapper });
    expect(result.current.upcomingShoots).toEqual([]);
    expect(mocks.get).not.toHaveBeenCalled();
  });

  it.each(['cancelled', 'canceled', 'declined', 'no_show', 'no-show'])(
    'does not revive %s work from a stale delivered status and unfinished assignment', async (workflowStatus) => {
      mocks.get.mockResolvedValue({ data: { data: [{
        ...record(42, 'delivered'), workflow_status: workflowStatus,
        editor_assignments: [{ lane: 'video', editor_id: 7, ready: false }],
      }], meta: { last_page: 1 } } });
      const { result } = renderHook(() => useEditorDashboardQueue(7, true), { wrapper });
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(result.current.upcomingShoots).toEqual([]);
      expect(result.current.deliveredShoots).toEqual([]);
      expect(result.current.sourceShoots).toEqual([]);
    },
  );

  it.each(['delivered', 'ready_for_client', 'admin_verified', 'client_delivered', 'workflow_completed', 'delivered_to_client', 'finalized'])(
    'keeps the unfinished assigned lane for the delivery alias %s', async (status) => {
      mocks.get.mockResolvedValue({ data: { data: [{
        ...record(42, status), editor_assignments: [{ lane: 'video', editor_id: 7, ready: false }],
      }], meta: { last_page: 1 } } });
      const { result } = renderHook(() => useEditorDashboardQueue(7, true), { wrapper });
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(result.current.upcomingShoots.map(shoot => shoot.id)).toEqual(['42']);
      expect(result.current.deliveredShoots).toEqual([]);
    },
  );
});
