import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VideoPrice } from '../types';
import { CreateCheckout } from './CreateCheckout';

const price = (credits: boolean): Extract<VideoPrice, { required: true }> => ({
  required: true,
  available: true,
  pricing: { totalPriceCents: 2500, creditCostCents: 2500, versions: 1, aiClips: 2, reusedClips: 1,
    lines: [{ label: 'Listing video', quantity: 1, unitCents: 1900, cents: 1900 }, { label: 'AI clip', quantity: 2, unitCents: 300, cents: 600 }] },
  credits: { available: credits, availableCents: credits ? 6000 : 1000, shortfallCents: credits ? 0 : 1500, reason: credits ? null : 'insufficient_credits' },
  card: { available: true, reason: null },
});

describe('Create video checkout', () => {
  afterEach(cleanup);

  it('shows the itemised price and pays with credit by default', () => {
    const onConfirm = vi.fn();
    render(<CreateCheckout open price={price(true)} busy={false} error={null} onClose={() => undefined} onConfirm={onConfirm} />);
    expect(screen.getByText('AI clip × 2')).toBeTruthy();
    expect(screen.getByText(/1 AI clip is already made/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Create video · $25.00' }));
    expect(onConfirm).toHaveBeenCalledWith({ funding: 'credits', expectedCents: 2500 });
  });

  it('falls back to card when credit is short', () => {
    const onConfirm = vi.fn();
    render(<CreateCheckout open price={price(false)} busy={false} error={null} onClose={() => undefined} onConfirm={onConfirm} />);
    expect(screen.getByRole('radio', { name: /Editing credit/ }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByText('Not enough editing credit left this month.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continue to payment · $25.00' }));
    expect(onConfirm).toHaveBeenCalledWith({ funding: 'card', expectedCents: 2500 });
  });
});
