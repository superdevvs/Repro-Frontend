import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchPhotographerEarnings, recordPhotographerPayments } from './photographerAccountingService';
import type { WeeklyInvoice } from './invoiceService.types';

vi.mock('@/config/env', () => ({ API_BASE_URL: 'https://dashboard.test' }));
vi.mock('@/services/api', () => ({ getApiHeaders: () => ({ 'X-Test': 'dashboard' }) }));
afterEach(() => vi.unstubAllGlobals());

describe('Photographer accounting API', () => {
  it('uses separate admin and personal GET paths without sending a payee ID', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ periods: {} }) });
    vi.stubGlobal('fetch', fetcher);
    await fetchPhotographerEarnings(false);
    await fetchPhotographerEarnings(true);
    expect(fetcher.mock.calls.map(call => call[0])).toEqual([
      'https://dashboard.test/api/photographer/invoices/earnings',
      'https://dashboard.test/api/admin/invoices/photographer-earnings',
    ]);
  });

  it('sends each expected payee, revision and integer-cent total for validation', async () => {
    const response = [{ id: 12, status: 'paid', amount: 105.47 }, { id: 13, status: 'skipped', reason: 'Already paid.' }];
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ results: response }) });
    vi.stubGlobal('fetch', fetcher);
    const invoices = [
      { id: 12, total_amount: 105.47, payout_review: { revision: 0 }, photographer: { id: 23 } },
      { id: 13, total_amount: 23.1, payout_review: { revision: 4 }, payee: { id: 32 } },
    ] as WeeklyInvoice[];
    const payment = { payment_method: 'ach', reference: 'TX-21', paid_at: '2026-05-01' };
    expect(await recordPhotographerPayments(invoices, payment)).toEqual(response);
    const [url, request] = fetcher.mock.calls[0];
    expect(url).toBe('https://dashboard.test/api/admin/invoices/photographer-payments');
    expect(request.method).toBe('POST');
    expect(JSON.parse(request.body)).toEqual({
      ...payment,
      invoices: [
        { id: 12, photographer_id: 23, revision: 0, amount_cents: 10547 },
        { id: 13, photographer_id: 32, revision: 4, amount_cents: 2310 },
      ],
    });
  });
});
