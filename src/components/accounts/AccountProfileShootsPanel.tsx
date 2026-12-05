import { useState } from 'react';
import { CalendarDays, ChevronRight, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { InlineSpinner } from '@/components/ui/inline-spinner';
import type { useAccountProfileShoots } from '@/hooks/useAccountProfileShoots';
import type { ShootData } from '@/types/shoots';
import { formatWorkflowStatus } from '@/utils/status';
import { getAccountProfileShootDate } from '@/components/accounts/accountProfileShoots';
import { getShootDisplayStatus } from '@/utils/activeShootWork';
import { parseLocalYmd } from '@/utils/shootLocalDate';

type ShootQuery = ReturnType<typeof useAccountProfileShoots>;

const dateFormatter = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const countFormatter = new Intl.NumberFormat();
const pageSize = 10;

function formatProfileDate(value?: string | null, fallback = '—') {
  const date = parseLocalYmd(value);
  return Number.isNaN(date.getTime()) ? fallback : dateFormatter.format(date);
}

export function AccountProfileShootStats({ query }: { query: ShootQuery }) {
  const data = query.isError ? undefined : query.data;
  const totals = [
    { label: 'Total Shoots', value: data?.totalShoots },
    { label: 'Completed', value: data?.completedShoots },
    { label: 'Upcoming', value: data?.upcomingShoots },
  ];

  return (
    <div>
      <dl aria-label="Shoot statistics" aria-busy={query.isPending && query.isFetching} className="grid grid-cols-4 divide-x divide-border/70 overflow-hidden rounded-xl border border-border/70 bg-card">
        {totals.map(({ label, value }) => (
          <div key={label} className="flex min-w-0 flex-col-reverse justify-end gap-0.5 px-1.5 py-2.5 text-center sm:px-3 sm:py-3">
            <dt className="text-[11px] leading-4 text-muted-foreground sm:text-xs">{label}</dt>
            <dd className="text-xl font-semibold leading-6 tabular-nums">{value == null ? '—' : countFormatter.format(value)}</dd>
          </div>
        ))}
        <div className="flex min-w-0 flex-col-reverse justify-end gap-0.5 px-1.5 py-2.5 text-center sm:px-3 sm:py-3">
          <dt className="text-[11px] leading-4 text-muted-foreground sm:text-xs">Last Shoot</dt>
          <dd className="grid min-h-6 place-items-center text-xs font-semibold leading-tight sm:text-sm">{formatProfileDate(data?.lastShootDate)}</dd>
        </div>
      </dl>
      {query.isPending && query.isFetching && <span role="status" className="sr-only">Loading shoot statistics</span>}
      {query.isError && (
        <p role="status" className="mt-2 text-xs text-muted-foreground">Shoot statistics are unavailable.</p>
      )}
    </div>
  );
}

function ShootRow({ shoot, canOpenShoot }: { shoot: ShootData; canOpenShoot: boolean }) {
  const address = shoot.location?.address || shoot.location?.fullAddress || `Shoot #${shoot.id}`;
  const date = formatProfileDate(getAccountProfileShootDate(shoot), 'Date not set');
  const status = formatWorkflowStatus(getShootDisplayStatus(shoot));
  const rowClass = 'flex min-w-0 items-center gap-2.5 px-3 py-3 sm:gap-3 sm:px-4';
  const content = (
    <>
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
        <CalendarDays aria-hidden="true" className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-medium">{address}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{date}</p>
      </div>
      <Badge variant="outline" className="max-w-[38%] shrink-0 rounded-md px-1.5 py-0.5 text-[11px] leading-tight text-muted-foreground sm:px-2">{status}</Badge>
    </>
  );

  if (!canOpenShoot) return <div className={rowClass}>{content}</div>;

  return (
    <Link
      to={`/shoots/${encodeURIComponent(String(shoot.id))}`}
      className={rowClass + ' transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'}
    >
      {content}
      <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}

export function AccountProfileShootsPanel({ query, canOpenShoot }: { query: ShootQuery; canOpenShoot: boolean }) {
  const [visibleCount, setVisibleCount] = useState(pageSize);

  if (query.isPending) {
    return (
      <div role="status" className="flex min-h-32 items-center justify-center gap-2 text-sm text-muted-foreground">
        <InlineSpinner aria-hidden="true" className="h-4 w-4" /> Loading shoots…
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="space-y-3 rounded-xl border border-border/70 p-4">
        <p role="alert" className="text-sm">Could not load this account’s shoots.</p>
        <Button variant="outline" size="sm" onClick={() => void query.refetch()} disabled={query.isFetching}>
          <RefreshCw aria-hidden="true" className="h-4 w-4" /> {query.isFetching ? 'Retrying…' : 'Retry'}
        </Button>
      </div>
    );
  }

  const { shoots } = query.data;
  if (!shoots.length) return <EmptyState icon="shoots" title="No shoots found" size="compact" />;

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-border/70 overflow-hidden rounded-xl border border-border/70 bg-card">
        {shoots.slice(0, visibleCount).map((shoot) => (
          <li key={shoot.id}><ShootRow shoot={shoot} canOpenShoot={canOpenShoot} /></li>
        ))}
      </ul>
      {visibleCount < shoots.length && (
        <Button type="button" variant="outline" className="w-full" onClick={() => setVisibleCount((count) => count + pageSize)}>
          Show more shoots
        </Button>
      )}
    </div>
  );
}