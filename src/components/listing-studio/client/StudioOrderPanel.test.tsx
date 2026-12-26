import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@testing-library/jest-dom/vitest';
import { StudioOrderPanel } from './StudioOrderPanel';
import { studioOrderActive } from './studioPresentation';
import { listingStudioClient } from '@/services/listingStudioClientService';
import type { StudioOrder } from '@/types/listingStudioClient';
import fixtures from './studioFixtures.test-data.json';

vi.mock('@/services/listingStudioClientService', () => ({ listingStudioClient: { order: vi.fn(), cancelOrder: vi.fn(), preview: vi.fn(), download: vi.fn(), video: vi.fn() } }));
let queryClient: QueryClient; let current: StudioOrder;
function view() { return render(<QueryClientProvider client={queryClient}><StudioOrderPanel accountId="42" orderId={current.id} onCheckout={vi.fn()} onRevision={vi.fn()} checkoutBusy={false} /></QueryClientProvider>); }
beforeEach(() => {
  vi.clearAllMocks(); queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const base = fixtures.order as StudioOrder;
  current = { ...base, funding: { ...base.funding, method: 'card', status: 'pending' }, item: { ...base.item, status: 'awaiting_funding', source: { ...base.item.source, originalPreviewAvailable: false }, previewAvailable: false, error: null }, actions: { ...base.actions, canCheckout: true, canCancel: true, canDownload: false, canRequestRevision: false } };
  vi.mocked(listingStudioClient.order).mockImplementation(async () => current);
});
afterEach(() => { cleanup(); queryClient.clear(); vi.restoreAllMocks(); });
describe('order recovery and unpaid cancellation', () => {
  it('allows cancellation but blocks payment for a pending holiday video during beta', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-27T12:00:00Z'));
    current = { ...current, service: 'holiday', item: { ...current.item, options: { video: true } } };
    view();
    expect(await screen.findByRole('button', { name: /Pay .* securely/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel unpaid order' })).toBeEnabled();
    expect(screen.getByRole('timer')).toBeVisible();
  });
  it('keeps a completed still in progress until the video settles and only fetches it on demand', async () => {
    current = { ...current, service: 'holiday', item: { ...current.item, status: 'completed', videoStatus: 'queued',
      options: { santa: true, decorations: 'off', snow: 'none' } }, actions: { ...current.actions, canDownload: true, canCheckout: false, canCancel: false } };
    expect(studioOrderActive(current)).toBe(true);
    current.item.videoStatus = 'processing';
    expect(studioOrderActive(current)).toBe(true);
    current.item.videoStatus = 'failed';
    expect(studioOrderActive(current)).toBe(false);
    current.item.videoStatus = 'completed';
    expect(studioOrderActive(current)).toBe(false);
    vi.mocked(listingStudioClient.video).mockRejectedValue(new Error('offline'));
    view();
    expect(await screen.findByText('No snow · No decorations · Santa · 5s video')).toBeVisible();
    expect(listingStudioClient.video).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'View video' }));
    expect(listingStudioClient.video).toHaveBeenCalledWith(current.id, expect.any(AbortSignal));
    expect(await screen.findByRole('alert')).toHaveTextContent('The video could not be loaded');
    expect(screen.getByRole('button', { name: 'Download full-size photo' })).toBeEnabled();
  });
  it('shows a structured safe recovery message without rendering its object or enabling checkout', async () => {
    current = { ...current, item: { ...current.item, status: 'needs_attention', error: { code: 'provider_pending', message: 'The original processing request is being checked.' } }, actions: { ...current.actions, canCheckout: false, canCancel: false } };
    view(); await screen.findByText('The original processing request is being checked.');
    expect(screen.queryByRole('button', { name: 'Cancel unpaid order' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pay .* securely/ })).not.toBeInTheDocument();
  });
  it('cancels one eligible unpaid order and uses the returned server state', async () => {
    vi.mocked(listingStudioClient.cancelOrder).mockImplementation(async () => {
      current = { ...current, item: { ...current.item, status: 'cancelled' }, actions: { ...current.actions, canCheckout: false, canCancel: false } }; return current;
    });
    view(); await screen.findByRole('button', { name: 'Cancel unpaid order' });
    await userEvent.dblClick(screen.getByRole('button', { name: 'Cancel unpaid order' }));
    await screen.findByText('Cancelled');
    expect(listingStudioClient.cancelOrder).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Cancel unpaid order' })).not.toBeInTheDocument();
  });
  it('does not imply rendering has started while payment or refund review holds the order', async () => {
    current = { ...current, item: { ...current.item, status: 'needs_attention', error: { code: 'payment_review', message: 'Payment details are being checked.' } }, actions: { ...current.actions, canCheckout: false, canCancel: false } };
    view(); await screen.findByText(/This order is on hold because of its payment or refund status/);
    expect(screen.queryByText(/Its processing request is saved/)).not.toBeInTheDocument();
  });
  it('refreshes a refused cancellation without treating an unresolved payment as cancelled', async () => {
    vi.mocked(listingStudioClient.cancelOrder).mockImplementation(async () => {
      current = { ...current, actions: { ...current.actions, canCheckout: false, canCancel: false } };
      throw { response: { status: 409, data: { code: 'order_cancellation_unavailable', message: 'Payment confirmation is still pending.' } } };
    });
    view(); await screen.findByRole('button', { name: 'Cancel unpaid order' });
    await userEvent.click(screen.getByRole('button', { name: 'Cancel unpaid order' }));
    await screen.findByText('Payment confirmation is still pending.');
    expect(screen.queryByText('Cancelled')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel unpaid order' })).not.toBeInTheDocument();
  });
});
