import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PhotographerEarningsToDate } from './PhotographerEarningsToDate';
import { fetchPhotographerEarnings } from '@/services/photographerAccountingService';

vi.mock('@/services/photographerAccountingService', () => ({ fetchPhotographerEarnings: vi.fn() }));
afterEach(cleanup);

const line = (amount: number) => ({ total_cents: amount, provisional_cents: 123, paid_cents: 100 });
const periods = { week: line(5500), month: line(16000), quarter: line(75000), year: line(195000) };
const summary = {
  periods,
  starts: { week: '2026-10-18', month: '2026-10-01', quarter: '2026-10-01', year: '2026-01-01' },
  through: '2026-10-20',
  timezone: 'America/New_York',
  photographers: [{ id: 7, name: 'Alex', periods: { ...periods, week: line(4400) } }],
};

describe('Earnings to date', () => {
  it('shows all four periods, fully paid and provisional amounts, and filters by payee', async () => {
    vi.mocked(fetchPhotographerEarnings).mockResolvedValue(summary);
    render(<QueryClientProvider client={new QueryClient()}><PhotographerEarningsToDate scope="admin" admin /></QueryClientProvider>);
    expect(await screen.findByText('$55.00')).toBeInTheDocument();
    for (const label of ['Week', 'Month', 'Quarter', 'Year']) expect(screen.getByText(label + ' to date')).toBeInTheDocument();
    expect(screen.getAllByText('$1.23 provisional')).toHaveLength(4);
    expect(screen.getAllByText('$1.00 fully paid')).toHaveLength(4);
    fireEvent.change(screen.getByLabelText('Earnings by photographer'), { target: { value: '7' } });
    expect(screen.getByText('$44.00')).toBeInTheDocument();
    expect(screen.queryByText('$55.00')).not.toBeInTheDocument();
  });

  it('keeps the photographer view scoped to self', async () => {
    vi.mocked(fetchPhotographerEarnings).mockResolvedValue({ ...summary, photographers: [] });
    render(<QueryClientProvider client={new QueryClient()}><PhotographerEarningsToDate scope="self" /></QueryClientProvider>);
    await screen.findByText('$55.00');
    expect(fetchPhotographerEarnings).toHaveBeenLastCalledWith(false, expect.anything());
    expect(screen.queryByLabelText('Earnings by photographer')).not.toBeInTheDocument();
  });
});
