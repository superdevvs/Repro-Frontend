import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PhotographerInvoiceReviewWorkspace } from './PhotographerInvoiceReviewWorkspace';
import type { WeeklyInvoice, WeeklyInvoiceReviewQueueResponse } from '@/services/invoiceService';
import { fetchAdminInvoiceReviewQueue, fetchAdminInvoiceReviewDetail, approveWeeklyInvoice } from '@/services/invoiceService';
import { recordPhotographerPayments } from '@/services/photographerAccountingService';

const mocks = vi.hoisted(() => ({ toast: vi.fn() }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock('@/services/photographerAccountingService', () => ({ recordPhotographerPayments: vi.fn() }));
vi.mock('@/services/invoiceService', () => ({
  fetchAdminInvoiceReviewQueue: vi.fn(), fetchAdminInvoiceReviewDetail: vi.fn(), approveWeeklyInvoice: vi.fn(),
  adminRejectWeeklyInvoice: vi.fn(), downloadInvoiceCsv: vi.fn(),
}));
vi.mock('@/utils/invoiceDownloads', () => ({ downloadInvoicePdf: vi.fn(), downloadInvoicesPdf: vi.fn() }));
vi.mock('@/utils/accountingExports', () => ({ exportRowsAsCsv: vi.fn(), exportRowsAsExcel: vi.fn(), exportRowsAsPdf: vi.fn() }));
vi.mock('@/components/invoices/InvoiceApprovalDialog', () => ({ InvoiceApprovalDialog: () => null }));
vi.mock('./PayoutReportPanel', () => ({ PayoutReportPanel: () => null }));
vi.mock('./InvoiceDateFilterToolbar', () => ({ InvoiceDateFilterToolbar: () => null }));
vi.mock('./InvoiceReviewWorkspaceParts', () => ({
  EmptyQueueState: () => <p>Empty queue</p>,
  DetailShell: ({ invoice, detailLoading, onApprove }: { invoice: WeeklyInvoice | null; detailLoading: boolean; onApprove: () => void }) =>
    detailLoading ? <p>Loading selected detail</p> : invoice ? <div><p>Selected detail {invoice.id}</p><button onClick={onApprove}>Approve selected</button></div> : <p>No selected detail</p>,
}));

const invoices = [
  { id: 1, photographer: { id: 11, name: 'Alice', email: 'alice@example.com' }, approval_status: 'pending_approval', total_amount: 100, billing_period_start: '2026-09-20', billing_period_end: '2026-09-26' },
  { id: 2, photographer: { id: 12, name: 'Bob', email: 'bob@example.com' }, approval_status: 'pending_approval', total_amount: 200, billing_period_start: '2026-09-20', billing_period_end: '2026-09-26' },
] as WeeklyInvoice[];
const response = { data: invoices, total: 2, current_page: 1, last_page: 1, summary: { invoice_count: 2, total_amount: 300, needs_review_count: 2, approved_count: 0, returned_count: 0 } } as WeeklyInvoiceReviewQueueResponse;
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fetchAdminInvoiceReviewQueue).mockResolvedValue(response);
  vi.mocked(fetchAdminInvoiceReviewDetail).mockImplementation(async (id) => invoices.find((invoice) => invoice.id === id)!);
});
afterEach(cleanup);
describe('Accounts review queue', () => {
  it('keeps payment controls out of export-only and sales-rep workspaces', async () => {
    const { rerender } = render(<PhotographerInvoiceReviewWorkspace />);
    await screen.findByText('Selected detail 1');
    expect(screen.queryByText('Record photographer payments')).not.toBeInTheDocument();
    rerender(<PhotographerInvoiceReviewWorkspace role="salesRep" canRecordPayouts />);
    expect(screen.queryByText('Record photographer payments')).not.toBeInTheDocument();
  });

  it('records only selected approved payouts after confirmation and reports skipped invoices', async () => {
    const approved = invoices.map(invoice => ({ ...invoice, bulk_payable: true,
      approval_status: 'accounts_approved', payout_review: { revision: 4, label: 'Accounts approved', has_changes: false } }));
    vi.mocked(fetchAdminInvoiceReviewQueue).mockResolvedValue({ ...response,
      data: [...approved, { ...approved[0], id: 3, bulk_payable: false }] });
    vi.mocked(recordPhotographerPayments).mockResolvedValue([{ id: 1, status: 'paid', amount: 100 }, { id: 2, status: 'skipped', reason: 'Already paid.' }]);
    render(<PhotographerInvoiceReviewWorkspace canRecordPayouts />);
    await screen.findByText('Selected detail 1');
    fireEvent.click(screen.getByLabelText('Select invoice W-1 for export'));
    fireEvent.click(screen.getByText('Record photographer payments'));
    await waitFor(() => expect(fetchAdminInvoiceReviewQueue).toHaveBeenCalledWith(expect.objectContaining({ approval_status: 'approved_unpaid' })));
    const first = await screen.findByLabelText('Select invoice W-1 for payment');
    expect(first).not.toBeChecked();
    expect(screen.getByLabelText('Select invoice W-3 for payment')).toBeDisabled();
    fireEvent.click(first);
    fireEvent.click(screen.getByLabelText('Select invoice W-2 for payment'));
    fireEvent.click(screen.getByText('Mark selected as paid'));
    expect(await screen.findByText('2 selected · $300.00')).toBeInTheDocument();
    expect(screen.getByText('Confirm paid')).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Payment date'), { target: { value: '2026-10-07' } });
    fireEvent.change(screen.getByLabelText('Payment method'), { target: { value: 'check' } });
    expect(screen.getByText('Confirm paid')).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Check number'), { target: { value: '1234' } });
    fireEvent.click(screen.getByText('Confirm paid'));
    expect(await screen.findByText('W-2 · Already paid.')).toBeInTheDocument();
    expect(recordPhotographerPayments).toHaveBeenCalledExactlyOnceWith(approved, { paid_at: '2026-10-07', payment_method: 'check', reference: '1234' });
    expect(screen.getByText('Mark selected as paid')).toBeDisabled();
  });

  it('uses the Home reporting period and preserves the review status when dates change', async () => {
    const { rerender } = render(<PhotographerInvoiceReviewWorkspace reportingRange={{ startDate: '2026-09-10', endDate: '2026-10-09' }} />);
    await waitFor(() => expect(fetchAdminInvoiceReviewQueue).toHaveBeenLastCalledWith(expect.objectContaining({ start: '2026-09-10', end: '2026-10-09', approval_status: 'pending_approval' })));
    fireEvent.change(screen.getByRole('combobox', { name: 'Review status' }), { target: { value: 'approved' } });
    await waitFor(() => expect(fetchAdminInvoiceReviewQueue).toHaveBeenLastCalledWith(expect.objectContaining({ approval_status: 'approved' })));
    rerender(<PhotographerInvoiceReviewWorkspace reportingRange={{ startDate: '2026-10-01', endDate: '2026-10-09' }} />);
    await waitFor(() => expect(fetchAdminInvoiceReviewQueue).toHaveBeenLastCalledWith(expect.objectContaining({ start: '2026-10-01', end: '2026-10-09', approval_status: 'approved', page: 1 })));
  });
  it('omits the status parameter for All records and sends row-count changes to server pagination', async () => {
    render(<PhotographerInvoiceReviewWorkspace />);
    await screen.findByText('Selected detail 1');
    fireEvent.change(screen.getByRole('combobox', { name: 'Review status' }), { target: { value: 'all' } });
    await waitFor(() => expect(fetchAdminInvoiceReviewQueue).toHaveBeenLastCalledWith(expect.objectContaining({ approval_status: undefined, page: 1, per_page: 6 })));
    fireEvent.change(screen.getByRole('combobox', { name: 'Invoices per page' }), { target: { value: '12' } });
    await waitFor(() => expect(fetchAdminInvoiceReviewQueue).toHaveBeenLastCalledWith(expect.objectContaining({ per_page: 12, page: 1 })));
  });

  it('cannot approve the previous invoice while the next selected detail is loading or fails', async () => {
    let rejectDetail!: (error: Error) => void;
    const pending = new Promise<WeeklyInvoice>((_, reject) => { rejectDetail = reject; });
    vi.mocked(fetchAdminInvoiceReviewDetail).mockResolvedValueOnce(invoices[0]).mockReturnValueOnce(pending);
    render(<PhotographerInvoiceReviewWorkspace />);
    await screen.findByText('Selected detail 1');
    fireEvent.click(screen.getByRole('button', { name: /Bob/ }));
    expect(await screen.findByText('Loading selected detail')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve selected' })).not.toBeInTheDocument();
    await act(async () => rejectDetail(new Error('detail unavailable')));
    expect(await screen.findByText('No selected detail')).toBeInTheDocument();
    expect(approveWeeklyInvoice).not.toHaveBeenCalled();
  });
});
