import { useQuery } from '@tanstack/react-query';
import { RefreshCw, Sparkles } from 'lucide-react';
import { useAuth } from '@/components/auth/AuthProvider';
import { GenerationBreakdown } from '@/components/listing-studio/GenerationBreakdown';
import { studioBillingRole } from '@/lib/studioBillingAccess';
import { studioGenerationCredits } from '@/services/studioGenerationCredits';

export function RepGenerationBalance() {
  const { user, isImpersonating } = useAuth();
  if (!user?.id || isImpersonating || user.isActive === false || studioBillingRole(user.role) !== 'salesrep') return null;
  return <Balance key={user.id} scope={String(user.id)} />;
}

function Balance({ scope }: { scope: string }) {
  const balance = useQuery({
    queryKey: ['studio-generation-credits', 'rep', scope],
    queryFn: ({ signal }) => studioGenerationCredits.ownBalance(signal),
    retry: false, gcTime: 0, refetchInterval: 60000, refetchOnWindowFocus: true,
  });
  const current = !balance.isError && balance.data && String(balance.data.id) === scope ? balance.data : null;
  const amount = current?.shared_remaining;
  return <aside aria-label="Photo generation credits"
    className="mb-3 flex min-w-0 items-center gap-2 rounded-xl border border-[var(--desk-line)] bg-[var(--desk-panel)] px-3 py-2 text-[var(--desk-ink)] sm:gap-3">
    <Sparkles size={17} className="hidden shrink-0 text-[var(--desk-accent)] sm:block" aria-hidden />
    <div className="min-w-0 flex-1">
      {current && amount != null ? (
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <strong className="text-sm font-semibold tabular-nums">{amount.toLocaleString()} photo {amount === 1 ? 'generation' : 'generations'} left</strong>
          <div className="text-[var(--desk-muted)]"><GenerationBreakdown balance={current} /></div>
          {amount === 0 && <span className="w-full text-xs" role="status">All photo presets share this balance. Ask an admin for a top-up or wait for the monthly reset.</span>}
        </div>
      ) : balance.isPending ? <span role="status" className="text-sm">Checking photo credits…</span>
        : <span role="alert" className="text-sm">Photo balance unavailable. Refresh to try again.</span>}
    </div>
    <button type="button" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-[var(--desk-accent)] hover:bg-[var(--desk-tint)]"
      disabled={balance.isFetching} aria-label="Refresh photo balance" onClick={() => void balance.refetch()}>
      <RefreshCw size={16} className={balance.isFetching ? 'motion-safe:animate-spin' : ''} aria-hidden />
    </button>
  </aside>;
}
