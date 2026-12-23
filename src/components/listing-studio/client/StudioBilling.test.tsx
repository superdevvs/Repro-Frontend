import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@testing-library/jest-dom/vitest';
import { StudioBilling } from './StudioBilling';
import { listingStudioClient } from '@/services/listingStudioClientService';
import type { StudioAccount, StudioCatalog } from '@/types/listingStudioClient';
import fixtures from './studioFixtures.test-data.json';
import { billingRequest } from '../staff/staffFixtures.test-data';

vi.mock('@/services/listingStudioClientService', () => ({ listingStudioClient: { transactions: vi.fn(), subscriptionCheckout: vi.fn(), billingPortal: vi.fn() }, studioCheckoutUrl: vi.fn((value: string) => value) }));
let queryClient: QueryClient;
const account = { ...fixtures.account, subscription: null, capabilities: { ...fixtures.account.capabilities, canSubscribe: true } } as StudioAccount;
const catalog = fixtures.catalog as StudioCatalog;
function view(initialPlanCode?: string) { return render(<QueryClientProvider client={queryClient}><StudioBilling accountId="42" account={account} catalog={catalog} initialPlanCode={initialPlanCode} /></QueryClientProvider>); }
beforeEach(() => {
  sessionStorage.clear(); vi.clearAllMocks(); queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vi.mocked(listingStudioClient.transactions).mockResolvedValue({ transactions: [], pagination: { page: 1, perPage: 20, total: 0, hasMore: false } });
  vi.mocked(listingStudioClient.subscriptionCheckout).mockResolvedValue({ status: 'awaiting_webhook', url: null, nextAction: { type: 'await_payment' } });
});
afterEach(() => { cleanup(); queryClient.clear(); });
it('links to delivered shoots for shared generations even with no subscription or editing credit', async () => {
  const client = { ...account, credits: { ...account.credits, availableCents: 0 }, generationCredits: { sharedRemaining: 135 } };
  render(<QueryClientProvider client={queryClient}><MemoryRouter>
    <StudioBilling accountId="42" account={client} catalog={catalog} />
  </MemoryRouter></QueryClientProvider>);
  await screen.findByText('No Studio transactions yet.');
  expect(screen.getByText('No active subscription')).toBeVisible();
  expect(screen.getByText('$0')).toBeVisible();
  expect(screen.getByText('135 generation credits')).toBeVisible();
  expect(screen.getByText('AI edits')).toBeVisible();
  expect(screen.getByRole('link', { name: 'View shoots' })).toHaveAttribute('href', '/shoot-history');
});
describe('read-only billing preview', () => {
  it('shows credit activity and plan comparisons without opening billing or payment requests', async () => {
    const subscribed = { ...fixtures.account, generationCredits: { sharedRemaining: 1 }, pendingBilling: { count: 1, requests: [billingRequest] } } as StudioAccount;
    vi.mocked(listingStudioClient.transactions).mockResolvedValueOnce({
      transactions: [{
        id: 'tx-1', kind: 'credit_grant', status: 'succeeded', amountCents: 13500,
        balanceType: 'editing_credit', currency: 'usd', description: 'Monthly editing credit',
        orderId: null, subscriptionId: '42', createdAt: '2026-10-31T12:00:00Z', expiresAt: null,
      }],
      pagination: { page: 1, perPage: 20, total: 21, hasMore: true },
    });
    render(<QueryClientProvider client={queryClient}>
      <StudioBilling readOnly accountId="42" account={subscribed} catalog={catalog} onNewEdit={vi.fn()} />
    </QueryClientProvider>);
    expect(await screen.findByText('Monthly editing credit')).toBeVisible();
    expect(screen.getByText('$113')).toBeVisible();
    expect(screen.getByText('1 generation credit')).toBeVisible();
    expect(screen.queryByRole('link', { name: 'View shoots' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /manage subscription/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Pending billing changes' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Compare plans' }));
    expect(screen.getByText('Pro · Current plan')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Start an edit' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(listingStudioClient.transactions).toHaveBeenLastCalledWith(2);
    expect(listingStudioClient.billingPortal).not.toHaveBeenCalled();
  });

  it('ignores a linked plan even when the client can subscribe', async () => {
    const onPlanConsumed = vi.fn();
    render(<QueryClientProvider client={queryClient}>
      <StudioBilling readOnly accountId="42" account={account} catalog={catalog} initialPlanCode="pro" onPlanConsumed={onPlanConsumed} />
    </QueryClientProvider>);
    await screen.findByText('No Studio transactions yet.');
    expect(screen.getByRole('button', { name: 'Choose Pro' })).toBeDisabled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onPlanConsumed).not.toHaveBeenCalled();
    expect(listingStudioClient.subscriptionCheckout).not.toHaveBeenCalled();
  });
});

describe('subscription checkout recovery', () => {
  it('reviews a linked plan without starting checkout, then waits for the verified payment event', async () => {
    view('pro'); await screen.findByRole('dialog');
    expect(listingStudioClient.subscriptionCheckout).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Continue to secure checkout' }));
    await screen.findByText('Your existing checkout is saved. Subscription confirmation will appear here.');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
  it.each([['checkout_failed', true], ['checkout_expired', true], ['checkout_failed', false], ['payment_uncertain', true]])('rotates %s only with definitive retry authorization %s', async (code, retryWithNewKey) => {
    vi.mocked(listingStudioClient.subscriptionCheckout).mockRejectedValueOnce({ response: { status: 409, data: { code, message: 'Checkout needs another check.', data: { retryWithNewKey } } } });
    view('starter'); const user = userEvent.setup(); await screen.findByRole('dialog');
    await user.click(screen.getByRole('button', { name: 'Continue to secure checkout' }));
    await screen.findByRole('alert');
    const firstKey = vi.mocked(listingStudioClient.subscriptionCheckout).mock.calls[0][1];
    await user.click(screen.getByRole('button', { name: 'Continue to secure checkout' }));
    await waitFor(() => expect(listingStudioClient.subscriptionCheckout).toHaveBeenCalledTimes(2));
    const secondKey = vi.mocked(listingStudioClient.subscriptionCheckout).mock.calls[1][1];
    if (retryWithNewKey && ['checkout_failed', 'checkout_expired'].includes(code)) expect(secondKey).not.toBe(firstKey);
    else expect(secondKey).toBe(firstKey);
  });
});

it('keeps a lightbox subscriber’s actual plan while only offering Pro and Studio', async () => {
  const client = { ...fixtures.account, subscription: { ...fixtures.account.subscription, planCode: 'starter' } } as StudioAccount;
  render(<QueryClientProvider client={queryClient}>
    <StudioBilling lightbox accountId="42" account={client} catalog={catalog} />
  </QueryClientProvider>);
  await screen.findByText('No Studio transactions yet.');
  expect(screen.getByRole('region', { name: 'Current editing plan' })).toHaveTextContent('Starter');
  expect(screen.queryByRole('article', { name: 'Starter' })).not.toBeInTheDocument();
  expect(screen.getByRole('article', { name: 'Pro' })).toBeVisible();
  expect(screen.getByRole('article', { name: 'Studio' })).toBeVisible();
});

it('respects catalog checkout availability on linked plans', async () => {
  render(<QueryClientProvider client={queryClient}>
    <StudioBilling accountId="42" account={account} catalog={{ ...catalog, checkoutAvailable: false }} initialPlanCode="pro" />
  </QueryClientProvider>);
  await screen.findByText('No Studio transactions yet.');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Choose Pro' })).toBeDisabled();
});
