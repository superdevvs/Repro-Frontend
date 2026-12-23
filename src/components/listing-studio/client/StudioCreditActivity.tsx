import { useState } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import {
  ChevronDown, ChevronLeft, ChevronRight, CreditCard, Image, ListFilter,
  Loader2, SlidersHorizontal, Undo2, Wallet,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { StudioTransaction, StudioTransactionsPage } from '@/types/listingStudioClient';
import { studioDate, studioMoney } from './studioPresentation';
import './StudioCreditActivity.css';

interface StudioCreditActivityProps {
  history: UseQueryResult<StudioTransactionsPage>;
  page: number;
  setPage: (page: number) => void;
}

const transactionIcons = {
  credit_grant: Wallet,
  credit_usage: Image,
  credit_adjustment: SlidersHorizontal,
  credit_refund: Undo2,
  card_charge: CreditCard,
  card_refund: Undo2,
};

function ActivityRow({ transaction }: { transaction: StudioTransaction }) {
  const { amountCents, balanceType, createdAt, description, expiresAt, kind, status } = transaction;
  const Icon = transactionIcons[kind] ?? Wallet;
  const isCredit = balanceType === 'editing_credit';
  const AccountIcon = isCredit ? Wallet : CreditCard;
  return (
    <TableRow>
      <TableCell className="studio-activity-description">
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden="true" className="studio-activity-icon"><Icon /></span>
          <div className="min-w-0">
            <p className="font-medium text-foreground">{description}</p>
            <p className="mt-0.5 text-xs text-muted-foreground first-letter:uppercase">
              {expiresAt && status === 'succeeded' ? `Available through ${studioDate(expiresAt)}` : status}
            </p>
          </div>
        </div>
      </TableCell>
      <TableCell className="studio-activity-date">
        <time dateTime={createdAt}>{studioDate(createdAt)}</time>
      </TableCell>
      <TableCell className="studio-activity-account">
        <span className="inline-flex items-center gap-2">
          <AccountIcon aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
          {isCredit ? 'Editing credit' : 'Card'}
        </span>
      </TableCell>
      <TableCell className="studio-activity-amount">
        <span className={amountCents > 0 && status === 'succeeded' ? 'text-emerald-700 dark:text-emerald-300' : undefined}>
          {amountCents > 0 ? '+' : ''}{studioMoney(amountCents)}
        </span>
      </TableCell>
    </TableRow>
  );
}

export function StudioCreditActivity({ history, page, setPage }: StudioCreditActivityProps) {
  const [filter, setFilter] = useState('all');
  const { data, isFetching } = history;
  const paginated = page > 1 || Boolean(data?.pagination.hasMore);
  // Transactions are fetched one page at a time. Keep pagination available even
  // when there are no matches on the current page.
  const rows = data?.transactions.filter(t => filter === 'all' || filter === t.balanceType) ?? [];

  return (
    <section aria-label="Transactions" className="studio-credit-activity">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="studio-activity-title">Credit activity</h2>
        {data && (
          <label className="studio-activity-filter">
            <ListFilter aria-hidden="true" />
            <select aria-label="Filter credit activity" value={filter} onChange={event => setFilter(event.target.value)}>
              <option value="all">All activity</option>
              <option value="editing_credit">Editing credit</option>
              <option value="card">Card</option>
            </select>
            <ChevronDown aria-hidden="true" />
          </label>
        )}
      </div>
      <p className="text-xs leading-5 text-muted-foreground">
        Editing credit and individual Studio payments. Subscription invoices are available in billing management.
        {paginated && ' Filters apply to the current page only.'}
      </p>
      {history.isPending && (
        <p role="status" className="flex items-center gap-2 py-6 text-sm">
          <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />Loading transactions…
        </p>
      )}
      {history.isError && (
        <div role="alert" className="rounded-xl border px-5 py-3 text-sm">
          Your transactions could not be loaded.
          <Button variant="link" disabled={isFetching} onClick={() => void history.refetch()}>Try again</Button>
        </div>
      )}
      {data && (
        <div className="studio-activity-ledger">
          <Table aria-label="Credit activity">
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Activity</TableHead>
                <TableHead scope="col">Date</TableHead>
                <TableHead scope="col">Account</TableHead>
                <TableHead scope="col" className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(transaction => <ActivityRow key={transaction.id} transaction={transaction} />)}
              {!rows.length && (
                <TableRow>
                  <TableCell colSpan={4} className="studio-activity-empty">
                    {!data.transactions.length && !paginated ? 'No Studio transactions yet.' : 'No matching transactions on this page.'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
      {paginated && (
        <nav aria-label="Transaction pages" className="flex items-center justify-end gap-2">
          <span className="mr-1 text-xs text-muted-foreground" aria-live="polite">Page {page}</span>
          <Button variant="outline" size="icon" className="rounded-xl" aria-label="Previous" title="Previous"
            disabled={page === 1 || isFetching} onClick={() => setPage(page - 1)}>
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button variant="outline" size="icon" className="rounded-xl" aria-label="Next" title="Next"
            disabled={!data?.pagination.hasMore || isFetching} onClick={() => setPage(page + 1)}>
            <ChevronRight aria-hidden="true" />
          </Button>
        </nav>
      )}
    </section>
  );
}
