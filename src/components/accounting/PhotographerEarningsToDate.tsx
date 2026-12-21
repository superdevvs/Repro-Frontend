import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { registerInvoicesRefresh } from '@/realtime/realtimeRefreshBus';
import { fetchPhotographerEarnings } from '@/services/photographerAccountingService';
import { AccountingMetricStrip } from './AccountingMetricStrip';
import { formatCurrency } from './invoiceReviewWorkspaceUtils';

const periods = ['week', 'month', 'quarter', 'year'] as const;
const money = (cents: number) => formatCurrency(cents / 100);

export function PhotographerEarningsToDate({ scope, admin = false }: { scope: string; admin?: boolean }) {
  const [payee, setPayee] = useState('');
  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ['photographer-earnings-to-date', scope, admin],
    queryFn: ({ signal }) => fetchPhotographerEarnings(admin, signal),
    staleTime: 60_000,
    retry: 1,
  });
  useEffect(() => registerInvoicesRefresh(() => { void refetch(); }), [refetch]);
  const selected = data?.photographers.find(person => String(person.id) === payee);
  const amounts = selected?.periods ?? data?.periods;

  return <section aria-label="Earnings to date" className="min-w-0 space-y-3">
    <header className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 className="text-base font-semibold">Earnings to date</h2>
        <p className="text-xs text-muted-foreground">
          By work date{data && <> through {format(parseISO(data.through), 'MMM d, yyyy')} ({data.timezone})</>}. Includes expenses and adjustments.
        </p>
      </div>
      <div className="flex max-w-full items-center gap-2">
        {admin && data && <select aria-label="Earnings by photographer" className="h-9 min-w-0 rounded-md border bg-background px-2 text-sm"
          value={selected?.id ?? ''} onChange={event => setPayee(event.target.value)}>
          <option value="">All photographers</option>
          {data.photographers.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
        </select>}
        <Button variant="outline" size="icon" aria-label="Refresh earnings" onClick={() => void refetch()} disabled={isFetching}>
          <RefreshCw className={isFetching ? 'size-4 animate-spin' : 'size-4'} />
        </Button>
      </div>
    </header>
    {isError && <p role="alert" className="text-sm text-destructive">Could not update earnings. Refresh to try again.</p>}
    {!amounts && isFetching && <p role="status" className="text-sm text-muted-foreground">Loading earnings…</p>}
    {amounts && data && <AccountingMetricStrip label="Earnings by work date" metrics={periods.map(period => {
      const line = amounts[period];
      return {
        label: period[0].toUpperCase() + period.slice(1) + ' to date',
        value: money(line.total_cents),
        detail: <div className="space-y-0.5">
          <div>{money(line.paid_cents)} fully paid</div>
          <div>{money(line.total_cents - line.paid_cents - line.provisional_cents)} approved, unsettled</div>
          <div>{money(line.provisional_cents)} provisional</div>
          <div className="pt-1">Since {format(parseISO(data.starts[period]), 'MMM d')}</div>
        </div>,
      };
    })} />}
  </section>;
}
