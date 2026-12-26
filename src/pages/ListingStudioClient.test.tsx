import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beginStudioPurchase, readStudioPurchase } from '@/lib/listingStudioPurchase';
import { listingStudioClient } from '@/services/listingStudioClientService';
import type { StudioAccount, StudioCatalog, StudioOrder } from '@/types/listingStudioClient';
import fixtures from '@/components/listing-studio/client/studioFixtures.test-data.json';
import ListingStudioClient from './ListingStudioClient';

vi.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => ({ user: { id: '42', role: 'client' }, isAuthenticated: true, isImpersonating: false }),
}));
vi.mock('@/services/listingStudioClientService', () => ({
  listingStudioClient: { account: vi.fn(), catalog: vi.fn(), createOrder: vi.fn(), checkout: vi.fn() },
}));
vi.mock('@/features/marketing-studio/StudioSwitcher', () => ({ StudioSwitcher: () => null }));
vi.mock('@/features/marketing-studio/ListingGallery', () => ({ ListingGallery: () => null }));
vi.mock('@/components/listing-studio/client/StudioBilling', () => ({ StudioBilling: () => null }));
vi.mock('@/components/listing-studio/client/StudioClientHome', () => ({ StudioClientHome: () => null }));
vi.mock('@/components/listing-studio/client/StudioPhotos', () => ({
  StudioPhotos: ({ selectedOrderId }: { selectedOrderId: string }) => <p>Viewing order {selectedOrderId}</p>,
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-28T12:00:00Z'));
  vi.mocked(listingStudioClient.account).mockResolvedValue(fixtures.account as StudioAccount);
  vi.mocked(listingStudioClient.catalog).mockResolvedValue(fixtures.catalog as StudioCatalog);
  vi.mocked(listingStudioClient.checkout).mockResolvedValue({ status: 'awaiting_webhook' });
});

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

async function recover(options: StudioOrder['item']['options']) {
  const original = fixtures.order as StudioOrder;
  const order: StudioOrder = {
    ...original, service: 'holiday', item: { ...original.item, options },
    funding: { ...original.funding, method: 'card' }, actions: { ...original.actions, canCheckout: true },
  };
  const attempt = beginStudioPurchase('42', fixtures.quote.id, 'card');
  vi.mocked(listingStudioClient.createOrder).mockResolvedValue({ order, created: false, nextAction: { type: 'checkout' } });
  render(<QueryClientProvider client={new QueryClient()}>
    <MemoryRouter><ListingStudioClient /></MemoryRouter>
  </QueryClientProvider>);
  await userEvent.setup().click(await screen.findByRole('button', { name: 'Check existing request' }));
  expect(await screen.findByText(`Viewing order ${order.id}`)).toBeVisible();
  expect(listingStudioClient.createOrder).toHaveBeenCalledWith(attempt.quoteId, 'card', attempt.key);
  expect(readStudioPurchase('42')).toBeNull();
}

describe('Listing Studio recovered card orders', () => {
  it.each([{ video: true }, { santa: true }])('recovers %j without starting checkout during beta', async flags => {
    await recover(flags);
    expect(screen.getByText(/Your video order is saved.*January 1/)).toBeVisible();
    expect(listingStudioClient.checkout).not.toHaveBeenCalled();
  });

  it('still opens checkout for a recovered holiday photo', async () => {
    await recover({ snow: 'light' });
    expect(listingStudioClient.checkout).toHaveBeenCalledWith(fixtures.order.id, expect.any(String));
  });

  it('opens checkout for a recovered video once generation is available', async () => {
    vi.mocked(Date.now).mockReturnValue(Date.parse('2027-01-01T05:00:00Z'));
    await recover({ video: true });
    expect(listingStudioClient.checkout).toHaveBeenCalledWith(fixtures.order.id, expect.any(String));
  });
});
