import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { WeeklyInvoice } from '@/services/invoiceService';
import { recordPhotographerPayments, type PaymentResult } from '@/services/photographerAccountingService';
import { formatBillingPeriod, formatCurrency } from './invoiceReviewWorkspaceUtils';

interface Props {
  invoices: WeeklyInvoice[];
  disabled: boolean;
  onClear: () => void;
  onComplete: () => void;
}

export function PhotographerPaymentBatch({ invoices, disabled, onClear, onComplete }: Props) {
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState('');
  const [date, setDate] = useState('');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<PaymentResult[]>([]);
  const total = invoices.reduce((cents, invoice) => cents + Math.round(Number(invoice.total_amount) * 100), 0) / 100;
  const requiresReference = method === 'check' || method === 'other';
  const ready = !busy && !disabled && !!date && !!method && (!requiresReference || !!reference.trim()) && invoices.length > 0;
  const paid = results.filter(row => row.status === 'paid');
  const exceptions = results.filter(row => row.status !== 'paid');

  const confirm = async () => {
    if (sending.current || !ready) return;
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      const response = await recordPhotographerPayments(invoices, { paid_at: date, payment_method: method, reference: reference.trim() });
      setResults(response);
      setOpen(false);
      onComplete();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not verify payments. Check the queue before retrying.');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return <div className="space-y-2 rounded-lg border bg-card p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <p className="text-sm font-semibold">Approved and unpaid · {invoices.length} selected · {formatCurrency(total)}</p>
        <p className="text-xs text-muted-foreground">Select up to 50 invoices for payments already sent. Review partial payments individually.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {!!invoices.length && <Button variant="ghost" size="sm" onClick={onClear} disabled={busy}>Clear payment selection</Button>}
        <Button size="sm" disabled={disabled || busy || !invoices.length} onClick={() => {
          setError(''); setResults([]); setDate(''); setReference(''); setMethod(''); setOpen(true);
        }}>Mark selected as paid</Button>
      </div>
    </div>
    {!!results.length && <div role="status" className="max-h-36 overflow-y-auto text-sm">
      <p>{paid.length} marked paid · {formatCurrency(paid.reduce((sum, row) => sum + Number(row.amount), 0))} recorded · {exceptions.length} skipped or unresolved</p>
      {exceptions.map(row => <p key={row.id} className="text-destructive">W-{row.id} · {row.reason}</p>)}
    </div>}
    <Dialog open={open} onOpenChange={next => { if (!busy) setOpen(next); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg" onInteractOutside={event => { if (busy) event.preventDefault(); }}>
        <DialogHeader>
          <DialogTitle>Confirm photographer payments</DialogTitle>
          <DialogDescription>Record payments you already sent. This action does not transfer money.</DialogDescription>
        </DialogHeader>
        <div className="max-h-52 divide-y overflow-y-auto rounded-lg border px-3">
          {invoices.map(invoice => <div key={invoice.id} className="flex justify-between gap-3 py-2 text-sm">
            <div>
              <p className="font-medium">{invoice.photographer?.name ?? invoice.payee?.name} · W-{invoice.id}</p>
              <p className="text-xs text-muted-foreground">{formatBillingPeriod(invoice.billing_period_start, invoice.billing_period_end)}</p>
            </div>
            <strong>{formatCurrency(invoice.total_amount)}</strong>
          </div>)}
        </div>
        <p className="text-right font-semibold">{invoices.length} selected · {formatCurrency(total)}</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="min-w-0 space-y-1">
            <Label htmlFor="photographer-paid-date">Payment date</Label>
            <Input type="date" id="photographer-paid-date" disabled={busy} value={date} onChange={event => setDate(event.target.value)} />
          </div>
          <div className="min-w-0 space-y-1">
            <Label htmlFor="photographer-paid-method">Payment method</Label>
            <select id="photographer-paid-method" disabled={busy} value={method} onChange={event => setMethod(event.target.value)}
              className="h-10 w-full rounded-md border bg-background px-2 text-sm">
              <option value="">Choose method</option><option value="ach">ACH / bank transfer</option>
              <option value="zelle">Zelle</option><option value="check">Check</option>
              <option value="cash">Cash</option><option value="other">Other</option>
            </select>
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor="photographer-payment-reference">{method === 'check' ? 'Check number' : method === 'other' ? 'Payment notes' : 'Reference (optional)'}</Label>
          <Input id="photographer-payment-reference" disabled={busy} value={reference} maxLength={200} onChange={event => setReference(event.target.value)} />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
          <Button disabled={!ready} onClick={() => void confirm()}>{busy ? 'Recording…' : 'Confirm paid'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>;
}
