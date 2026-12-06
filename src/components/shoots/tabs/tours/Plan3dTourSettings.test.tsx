import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Plan3dTourSettings } from './Plan3dTourSettings';
import { usePublicTourVisibility } from './usePublicTourVisibility';

function Settings({ showStatus = false }: { showStatus?: boolean }) {
  const visibility = usePublicTourVisibility(42, undefined, { canManage: true, canOpenSavedLink: true, visibility: null }, vi.fn());
  return <Plan3dTourSettings shootId={42} visibility={visibility} showStatus={showStatus} />;
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('3D Plan Tour Settings', () => {
  it('starts both public audiences off and saves them independently', async () => {
    const request = vi.fn().mockResolvedValue(Response.json({ data: { show_3d_plan_on_branded: true } }));
    vi.stubGlobal('fetch', request);
    render(<Settings />);
    const branded = screen.getByRole('switch', { name: 'Show on Branded tour' });
    const mls = screen.getByRole('switch', { name: 'Show on MLS tours' });
    expect(branded).not.toBeChecked();
    expect(mls).not.toBeChecked();
    fireEvent.click(branded);
    await waitFor(() => expect(branded).toBeChecked());
    expect(mls).not.toBeChecked();
    expect(request).toHaveBeenCalledWith(expect.stringContaining('/api/shoots/42/tour-visibility'), expect.objectContaining({
      method: 'PATCH', body: JSON.stringify({ show_3d_plan_on_branded: true }),
    }));
  });

  it('picks up a newly imported plan while a visible staff pane stays mounted', async () => {
    vi.useFakeTimers();
    const request = vi.fn()
      .mockResolvedValueOnce(Response.json({ enabled: true, data: null }))
      .mockResolvedValueOnce(Response.json({ enabled: true, data: { status: 'processing', error_code: null, can_retry: false } }))
      .mockResolvedValueOnce(Response.json({ enabled: true, data: { status: 'ready', error_code: null, can_retry: false } }));
    vi.stubGlobal('fetch', request);

    try {
      render(<Settings showStatus />);
      await act(async () => { await vi.advanceTimersByTimeAsync(0); });
      expect(screen.getByRole('status')).toHaveTextContent('Awaiting a floor plan');
      await act(async () => { await vi.advanceTimersByTimeAsync(30000); });
      expect(screen.getByRole('status')).toHaveTextContent('Generating');
      await act(async () => { await vi.advanceTimersByTimeAsync(15000); });
      expect(screen.getByRole('status')).toHaveTextContent('Ready');
      expect(request).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('uses a sandboxed staff preview and clears it when the revision or authorization changes', async () => {
    vi.stubGlobal('ResizeObserver', class {
      constructor(private readonly callback: ResizeObserverCallback) {}
      observe() { this.callback([{ contentRect: new DOMRectReadOnly(0, 0, 800, 600) } as ResizeObserverEntry], this as unknown as ResizeObserver); }
      disconnect() {}
    });
    const path = '/api/shoots/42/3d-plan/preview';
    const html = '<!doctype html><title>Reviewed viewer shell</title>';
    const request = vi.fn()
      .mockResolvedValueOnce(Response.json({ data: { status: 'ready', error_code: null, can_retry: false, preview_url: path, revision: 'first' } }))
      .mockResolvedValueOnce(new Response(html, { headers: { 'Content-Type': 'text/html' } }))
      .mockResolvedValueOnce(Response.json({ data: { status: 'ready', error_code: null, can_retry: false, preview_url: path, revision: 'replacement' } }))
      .mockResolvedValueOnce(new Response(null, { status: 403 }));
    vi.stubGlobal('fetch', request);

    render(<Settings showStatus />);
    const trigger = await screen.findByRole('button', { name: /3D Plan/ });
    expect(request).toHaveBeenCalledTimes(1);
    fireEvent.click(trigger);

    const frame = await screen.findByTitle('Interactive 3D floor plan');
    expect(frame).toHaveAttribute('sandbox', 'allow-scripts');
    expect(frame).toHaveAttribute('referrerpolicy', 'no-referrer');
    expect(frame).toHaveAttribute('srcdoc', html);
    expect(frame).not.toHaveAttribute('src');
    expect(request).toHaveBeenNthCalledWith(2, expect.stringContaining(path), expect.objectContaining({
      headers: expect.objectContaining({ Accept: 'text/html' }),
    }));

    fireEvent(window, new Event('focus'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Preview 3D Plan' })).toBeInTheDocument();

    fireEvent(window, new Event('focus'));
    await waitFor(() => expect(screen.queryByRole('region', { name: '3D Plan status' })).not.toBeInTheDocument());
    expect(request).toHaveBeenCalledTimes(4);

  });
});
