import type { GenerationBalance } from '@/services/studioGenerationCredits';

const date = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

export function GenerationBreakdown({ balance }: { balance: GenerationBalance }) {
  const { monthly_limit: limit, included_remaining: included, top_up_remaining: extra, resets_at: reset } = balance;
  if (limit == null || included == null || extra == null) return null;
  return <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-normal tabular-nums">
    <span>{included.toLocaleString()} of {limit.toLocaleString()} monthly credits left</span>
    <span>{extra.toLocaleString()} extra</span>
    {reset && Number.isFinite(Date.parse(reset)) && (
      <time dateTime={reset} title={new Date(reset).toLocaleString()}>Resets {date.format(new Date(reset))}</time>
    )}
  </span>;
}
