import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

  it('fetches a staff preview only when opened and renders it in a sandboxed frame', async () => {
    vi.stubGlobal('ResizeObserver', class {
      constructor(private readonly callback: ResizeObserverCallback) {}
      observe() { this.callback([{ contentRect: new DOMRectReadOnly(0, 0, 800, 600) } as ResizeObserverEntry], this as unknown as ResizeObserver); }
      disconnect() {}
    });
    const path = '/api/shoots/42/3d-plan/preview';
    const html = '<!doctype html><title>Reviewed viewer shell</title>';
    const request = vi.fn()
      .mockResolvedValueOnce(Response.json({ data: { status: 'ready', error_code: null, can_retry: false, preview_url: path } }))
      .mockResolvedValueOnce(new Response(html, { headers: { 'Content-Type': 'text/html' } }));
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
  });
});
