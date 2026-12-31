import { useState } from 'react';
import { PageLoader } from '@/components/layout/PageLoader';
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight, Camera, Clapperboard, FileCheck2, FolderOpen, Megaphone, RefreshCw,
  ReceiptText, Snowflake, Sparkles, Users,
} from 'lucide-react';
import { apiClient } from '@/services/api';
import type { InterestSource } from '@/features/studio-video/VideoInterest';
import { useAuth } from '@/components/auth/AuthProvider';
import { Button } from '@/components/ui/button';
import { usePermission } from '@/hooks/usePermission';
import { canManageStudioBilling, studioBillingRole } from '@/lib/studioBillingAccess';
import { listingStudioManageHref } from '@/config/listingStudio';
import { studioRevisionsDashboardHref } from '@/utils/studioRevisionNavigation';
import { StudioSwitcher } from './StudioSwitcher';
import styles from './StudioSwitcher.module.css';

type Insights = {
  days: number; asOf: string; projects: number; byFormat: Record<string, number>;
  socialDesigns: number; socialPosts: number; publishedPosts: number;
  photoOrders: number; holidayOrders: number; completedOrders: number;
  previews: number; holidayPreviews: number; publishedPreviews: number;
  videoRenders: number; holidayVideos?: number; holidayVideoFailures?: number; requests: number; revisions: number;
  current: {
    activeSubscriptions: number; pendingRequests: number; openRevisions: number;
    ordersNeedingAttention: number; postsNeedingAttention: number;
  };
  recent: { kind: string; detail: string; status: string; at: string }[];
};

type Season = {
  startsOn: string; endsOn: string; paused: boolean; inSeason: boolean;
  ordersEnabled: boolean; previewsEnabled: boolean;
};
const seasonPath = '/marketing-studio/holiday';
const panel = 'min-w-0 rounded-2xl border bg-card p-4 sm:p-5';
const title = 'text-base font-semibold tracking-tight';
const muted = 'text-xs leading-5 text-muted-foreground';
const time = (date: string) => new Date(date).toLocaleString(undefined, {
  month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
});
const day = (date: string) => new Date(date + 'T12:00:00').toLocaleDateString(undefined, {
  month: 'short', day: 'numeric', year: 'numeric',
});

const interestSources: Record<InterestSource, string> = { reels: 'Reels', video_editor: 'Video editor', studio: 'Studio', holiday: 'Holiday' };
const emailStatuses = { pending: 'Pending', queued: 'Queued', sent: 'Sent', failed: 'Failed', skipped: 'Skipped' };
type Interest = {
  days: number;
  total: number;
  bySource: Record<InterestSource, number>;
  byStatus?: Record<keyof typeof emailStatuses, number>;
};

function InterestBreakdown({ label, names, values, total }: {
  label: string; names: Record<string, string>; values?: Record<string, number>; total: number;
}) {
  const keys = Object.keys(names);
  return (
    <div className="min-w-0">
      <h3 className="mb-2 text-xs font-semibold">{label}</h3>
      {values && keys.every(key => Number.isSafeInteger(values[key]) && values[key] >= 0) ? (
        <dl className="grid gap-1 text-xs leading-4">
          {keys.map(key => (
            <div key={key} className="flex items-center justify-between gap-2 sm:grid sm:grid-cols-[5rem_1fr]">
              <dt className="text-muted-foreground">{names[key]}</dt>
              <dd className="flex min-w-0 flex-1 items-center gap-3 font-medium tabular-nums">
                <span className="hidden h-1.5 flex-1 overflow-hidden rounded-full bg-muted sm:block" aria-hidden>
                  <span className="block h-full rounded-full bg-[var(--desk-accent)]" style={{ width: 100 * values[key] / total + '%' }} />
                </span>
                <span className="ml-auto min-w-6 text-right sm:ml-0">{values[key].toLocaleString()}</span>
              </dd>
            </div>
          ))}
        </dl>
      ) : <p className={muted}>Breakdown unavailable.</p>}
    </div>
  );
}

function VideoInterest({ query, days }: { query: UseQueryResult<Interest>; days: number }) {
  const data = query.isSuccess && query.data?.days === days && Number.isSafeInteger(query.data.total) && query.data.total >= 0
    ? query.data : undefined;
  return (
    <section aria-label="Video interest" className={panel + ' mt-4'}>
      <div className="grid min-w-0 grid-cols-2 gap-4 lg:grid-cols-3 lg:gap-8">
        <div className="col-span-2 lg:col-span-1">
          <h2 className={title}>Video interest</h2>
          {query.isPending ? <p role="status" className={muted}>Loading opt-ins…</p>
            : !data ? (
              <p role="alert" className={muted}>Video interest is unavailable.{' '}
                <button className="underline" disabled={query.isFetching} onClick={() => void query.refetch()}>Try again</button>
              </p>
            ) : (
              <>
                <p className="my-1 flex items-baseline gap-2 text-sm">
                  <strong className="text-3xl font-semibold tabular-nums">{data.total.toLocaleString()}</strong>
                  {data.total === 1 ? 'unique opt-in' : 'unique opt-ins'}
                </p>
                <p className={muted}>Last {days} days · Each account counts once.</p>
              </>
            )}
        </div>
        {data && data.total > 0 && (
          <>
            <InterestBreakdown label="First opt-in source" names={interestSources} values={data.bySource} total={data.total} />
            <InterestBreakdown label="Email status" names={emailStatuses} values={data.byStatus} total={data.total} />
          </>
        )}
      </div>
    </section>
  );
}

function HolidayControl({ scope }: { scope: string }) {
  const cache = useQueryClient();
  const [confirm, setConfirm] = useState<boolean>();
  const state = useQuery({
    queryKey: ['marketing', scope, 'holiday'],
    queryFn: async ({ signal }) => (await apiClient.get<Season>(seasonPath, { signal })).data,
    gcTime: 0, retry: false,
  });
  const { data } = state;
  const update = useMutation({
    mutationFn: (paused: boolean) => apiClient.put(seasonPath, { paused }),
    onSettled: async () => {
      setConfirm(undefined);
      await Promise.all([
        state.refetch(),
        cache.invalidateQueries({ queryKey: ['listing-studio-catalog'] }),
        cache.invalidateQueries({ queryKey: ['studio-managed-client'] }),
      ]);
    },
  });
  if (state.isError) return <Button variant="outline" onClick={() => void state.refetch()}>Reload seasonal controls</Button>;
  if (!data) return <p role="status">Loading seasonal controls…</p>;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={title + ' flex items-center gap-2'}><Snowflake size={18} />Christmas weather</h2>
        <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium" role="status">
          {!data.inSeason ? 'Outside season' : data.paused ? 'Paused' :
            data.ordersEnabled || data.previewsEnabled ? 'Active' : 'Unavailable'}
        </span>
      </div>
      <p className={muted}>{day(data.startsOn)} – {day(data.endsOn)} · Eastern time</p>
      <p className="text-sm">Photo orders {data.ordersEnabled ? 'on' : 'off'} · Listing previews {data.previewsEnabled ? 'on' : 'off'}</p>
      {data.inSeason && (confirm === !data.paused ? (
        <div className="space-y-3 rounded-xl bg-muted p-3">
          <p className="text-sm">{confirm ? 'Pause new holiday edits for everyone? Existing jobs will continue.' :
            'Resume holiday edits for everyone until the season ends?'}</p>
          <div className="flex gap-2">
            <Button disabled={update.isPending || state.isFetching} onClick={() => update.mutate(confirm)}>Confirm {confirm ? 'pause' : 'resume'}</Button>
            <Button variant="outline" disabled={update.isPending} onClick={() => setConfirm(undefined)}>Cancel</Button>
          </div>
        </div>
      ) : <Button variant="outline" disabled={update.isPending || state.isFetching}
        onClick={() => { update.reset(); setConfirm(!data.paused); }}>{data.paused ? 'Resume preset' : 'Pause preset'}</Button>)}
      {update.isError && <p role="alert" className="text-sm text-destructive">Could not confirm the change. Check the current status.</p>}
    </div>
  );
}

function Controls() {
  const { user, role } = useAuth();
  const permission = usePermission();
  const primary = user?.role ?? role;
  const manage = listingStudioManageHref();
  const actions = [
    { label: 'Requests', icon: FileCheck2, path: manage + '?listingStudio=1&listingStudioTab=requests' },
    { label: 'Subscriptions', icon: ReceiptText, path: manage + '?listingStudio=1&listingStudioTab=subscriptions' },
    { label: 'Plans & pricing', icon: ReceiptText, path: manage },
    ...(permission.can('dashboard', 'view') ? [{ label: 'Studio revisions', icon: Camera, path: studioRevisionsDashboardHref('') }] : []),
    ...(canManageStudioBilling(primary) ? [{ label: 'Client accounts', icon: Users, path: manage + '?tab=clients' }] : []),
    ...(studioBillingRole(primary) === 'superadmin' ? [{ label: 'Generation credits', icon: Sparkles, path: manage + '?tab=credits' }] : []),
    ...(permission.can('ai-editing', 'view') ? [{ label: 'Listing editor', icon: Sparkles, path: '/marketing-studio/listing?section=image' }] : []),
  ];
  return (
    <section className={panel}>
      <h2 className={title}>Studio controls</h2>
      <div className="mt-3 grid gap-1">
        {actions.map(({ label, icon: Icon, path }) =>
          <Link key={path} className="flex items-center gap-3 rounded-lg px-2 py-2.5 text-sm hover:bg-muted" to={path}>
            <Icon size={16} />{label}<ArrowUpRight className="ml-auto text-muted-foreground" size={15} />
          </Link>
        )}
      </div>
    </section>
  );
}

export default function StudioInsights({ scope }: { scope: string }) {
  const [days, setDays] = useState(30);
  const query = useQuery({
    queryKey: ['marketing', scope, 'insights', days],
    queryFn: async ({ signal }) => (await apiClient.get<Insights>('/marketing-studio/insights', { params: { days }, signal })).data,
    gcTime: 0, retry: false,
  });
  const interest = useQuery({
    queryKey: ['marketing', scope, 'video-interest', 'insights', days],
    queryFn: async ({ signal }) => (await apiClient.get<Interest>('/marketing-studio/video-interest/insights', { params: { days }, signal })).data,
    gcTime: 0, retry: false,
  });
  const refreshing = query.isFetching || interest.isFetching;
  const data = query.isError ? undefined : query.data;
  const metrics = data ? [
    { label: 'Saved projects', count: data.projects, hint: data.socialDesigns + ' social designs', Icon: FolderOpen },
    { label: 'Photo orders', count: data.photoOrders, hint: data.completedOrders + ' complete · ' + data.holidayOrders + ' holiday', Icon: Camera },
    { label: 'Social posts', count: data.socialPosts, hint: data.publishedPosts + ' published', Icon: Megaphone },
    { label: 'Video renders', count: data.videoRenders, hint: (data.holidayVideos ?? 0) + ' holiday · ' + (data.holidayVideoFailures ?? 0) + ' holiday failures', Icon: Clapperboard },
  ] : [];
  return (
    <div className={styles.page + " " + styles.inset}>
      <StudioSwitcher />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Studio insights</h1>
          <p className={muted}>All accounts{data && ' · Updated ' + time(data.asOf)}</p>
        </div>
        <div className="flex items-center gap-2">
          <select className="h-10 rounded-lg border bg-card px-3 text-sm" aria-label="Reporting period" value={days} onChange={e => setDays(Number(e.target.value))}>
            {[7, 30, 90].map(d => <option value={d} key={d}>Last {d} days</option>)}
          </select>
          <Button aria-label="Refresh insights" variant="outline" size="icon" disabled={refreshing}
            onClick={() => { void query.refetch(); void interest.refetch(); }}>
            <RefreshCw className={refreshing ? 'animate-spin' : ''} size={16} />
          </Button>
        </div>
      </div>
      {query.isPending && <PageLoader label="Loading insights" />}
      {query.isError && <p role="alert" className="my-4 text-sm">Could not refresh insights. <button className="underline" onClick={() => void query.refetch()}>Try again</button></p>}
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {metrics.map(({ label, count, hint, Icon }) => (
          <div key={label} className={panel + ' first:border-transparent first:bg-[#103d34] first:text-white'}>
            <div className="flex items-center justify-between gap-1 text-sm"><span>{label}</span><Icon size={17} aria-hidden /></div>
            <div className="my-2 text-3xl font-semibold tabular-nums">{count.toLocaleString()}</div>
            <p className="text-xs opacity-80">{hint}</p>
          </div>
        ))}
      </div>
      <VideoInterest query={interest} days={days} />
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(320px,1fr)]">
        {data && <div className="grid min-w-0 gap-4">
          <section className={panel}>
            <h2 className={title}>Current workload</h2>
            <p className={muted}>Across all dates · {data.current.activeSubscriptions} active subscriptions</p>
            <dl className="mt-4 grid grid-cols-2 gap-3">
              {Object.entries({ 'Pending requests': data.current.pendingRequests, 'Open revisions': data.current.openRevisions,
                'Orders needing attention': data.current.ordersNeedingAttention, 'Posts needing attention': data.current.postsNeedingAttention })
                .map(([label, value]) => <div key={label} className="rounded-xl bg-muted/60 p-3">
                  <dt className={muted}>{label}</dt><dd className="text-xl font-semibold">{value}</dd></div>)}
            </dl>
          </section>
          <section className={panel}>
            <h2 className={title}>Photo previews</h2>
            <p className="mt-2 text-sm">{data.previews} generated · {data.holidayPreviews} holiday · {data.publishedPreviews} published</p>
          </section>
          <section className={panel}>
            <h2 className={title}>Projects by format</h2>
            <p className={muted}>Created in the last {days} days</p>
            <div className="mt-4 grid gap-3">
              {Object.entries(data.byFormat).map(([key, value]) => (
                <div key={key} className="grid grid-cols-[6rem_1fr_auto] items-center gap-3 text-sm capitalize">
                  {key}<div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-emerald-700 dark:bg-emerald-400" style={{ width: 100 * value / Math.max(data.projects, 1) + '%' }} />
                  </div><strong>{value}</strong>
                </div>
              ))}
            </div>
          </section>
          <section className={panel}>
            <h2 className={title}>Recent activity</h2>
            <p className={muted}>{data.requests} new requests · {data.revisions} new revisions in {days} days</p>
            {!data.recent.length && <p className="mt-4 text-sm">No recent activity.</p>}
            <ul className="mt-2 divide-y">
              {data.recent.map((row, i) => <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <span className="capitalize">{row.kind} · {row.detail.replaceAll('_', ' ')}</span>
                <span className="rounded-full bg-muted px-2 py-1 text-xs capitalize">{row.status.replaceAll('_', ' ')}</span>
                <time className={muted} dateTime={row.at}>{time(row.at)}</time>
              </li>)}
            </ul>
          </section>
        </div>}
        <div className="grid min-w-0 gap-4">
          <section className={panel}><HolidayControl scope={scope} /></section>
          <Controls />
        </div>
      </div>
    </div>
  );
}
