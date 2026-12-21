import { API_BASE_URL } from '@/config/env';
import { getApiHeaders } from '@/services/api';
import type { WeeklyInvoice } from './invoiceService.types';

export type EarningsPeriod = 'week' | 'month' | 'quarter' | 'year';
type Periods = Record<EarningsPeriod, { total_cents: number; provisional_cents: number; paid_cents: number }>;

export interface PhotographerEarnings {
  through: string;
  timezone: string;
  starts: Record<EarningsPeriod, string>;
  periods: Periods;
  photographers: { id: number; name: string; periods: Periods }[];
}

export async function fetchPhotographerEarnings(admin: boolean, signal?: AbortSignal): Promise<PhotographerEarnings> {
  const path = admin ? '/admin/invoices/photographer-earnings' : '/photographer/invoices/earnings';
  const response = await fetch(API_BASE_URL + '/api' + path, { headers: getApiHeaders(), signal });
  if (!response.ok) throw new Error('Unable to load earnings.');
  return response.json();
}

export interface PaymentResult {
  id: number;
  status: 'paid' | 'skipped' | 'error';
  reason?: string;
  amount?: number;
}

export async function recordPhotographerPayments(
  invoices: WeeklyInvoice[],
  payment: { paid_at: string; payment_method: string; reference: string },
): Promise<PaymentResult[]> {
  const response = await fetch(API_BASE_URL + '/api/admin/invoices/photographer-payments', {
    method: 'POST',
    headers: getApiHeaders(),
    body: JSON.stringify({
      ...payment,
      invoices: invoices.map(invoice => ({
        id: invoice.id,
        photographer_id: invoice.photographer?.id ?? invoice.payee?.id,
        revision: invoice.payout_review?.revision,
        amount_cents: Math.round(Number(invoice.total_amount) * 100),
      })),
    }),
  });
  const data = await response.json();
  if (!response.ok || !Array.isArray(data.results)) {
    throw new Error(data.message || 'Unable to verify payment status. Refresh the queue before retrying.');
  }
  return data.results;
}
