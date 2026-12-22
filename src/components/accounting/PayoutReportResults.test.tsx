import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it } from 'vitest';
import type { PayoutReport } from '@/services/invoiceService';
import { PayoutReportResults } from './PayoutReportResults';
import { getPayoutReportRows } from './payoutReportDisplay';

afterEach(cleanup);
const report = {
  photographers: Array.from({ length: 8 }, (_, index) => ({ id: index, name: `Photographer ${index}`, email: `p${index}@example.com`, shoot_count: 2, gross_total: 200, average_value: 100 })),
  editors: [],
  sales_reps: [{ id: 0, name: 'Sales representative', email: 'sales@example.com', shoot_count: 3, gross_total: 1000, commission_rate: 0, commission_total: 0 }],
} as unknown as PayoutReport;
describe('Payout report scope and navigation', () => {
  it('shows eligible gross and discounts with the server-provided net and rounded payout', () => {
    const [rep] = getPayoutReportRows(report, 'salesRep');
    const { rerender } = render(<PayoutReportResults rows={[rep]} />);
    expect(screen.queryByText('Commissionable net')).not.toBeInTheDocument();
    rerender(<PayoutReportResults rows={[{
      ...rep, shoot_count: 2, gross_total: 540, commission_discount_amount: 27, commissionable_net: 513, commission_rate: 15, payout: 76.96,
    }]} />);
    const detail = screen.getByRole('complementary', { name: 'Selected payee payout' });
    expect(detail).toHaveTextContent('Eligible gross$540.00');
    expect(detail).toHaveTextContent('Discounts$27.00');
    expect(detail).toHaveTextContent('Commissionable net$513.00');
    expect(detail).toHaveTextContent('Payout in this report$76.96');
  });

  it('keeps role scope and actual commission totals without confusing gross revenue with payout', () => {
    expect(getPayoutReportRows(report, 'salesRep')).toHaveLength(1);
    expect(getPayoutReportRows(report, 'salesRep')[0]).toMatchObject({ payout: 0, commission_rate: 0 });
    expect(new Set(getPayoutReportRows(report, 'all').map((row) => row.key)).size).toBe(9);
  });
  it('uses the recorded payout including compensation and adjustments, even when the result is zero', () => {
    const rep = { ...report.sales_reps[0], commission_total: 56, compensation_total: 20, adjustment_total: -76, payout_total: 0 };
    const rows = getPayoutReportRows({ ...report, sales_reps: [rep] }, 'salesRep');
    expect(rows[0].payout).toBe(0);
    render(<PayoutReportResults rows={rows} />);
    const detail = screen.getByRole('complementary', { name: 'Selected payee payout' });
    expect(detail).toHaveTextContent('Payout in this report$0.00');
    expect(detail).toHaveTextContent('Commission$56.00');
    expect(detail).toHaveTextContent('Compensation$20.00');
    expect(detail).toHaveTextContent('Adjustments-$76.00');
  });
  it('paginates payees and searches all report rows without changing report totals', () => {
    render(<PayoutReportResults rows={getPayoutReportRows(report, 'photographer')} />);
    expect(screen.queryByRole('button', { name: 'Photographer 7' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next report page' }));
    expect(screen.getByRole('button', { name: 'Photographer 7' })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Search report payees' }), { target: { value: 'p7@' } });
    expect(screen.getByRole('button', { name: 'Photographer 7' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next report page' })).toBeDisabled();
    expect(screen.getByText('$1,600.00')).toBeInTheDocument();
  });
});
