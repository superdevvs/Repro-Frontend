import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  studio,
  names,
  root,
  description,
  saveFile,
  describeError,
  localInput,
  scheduleDate,
  status,
  timezone,
  weekDates,
  type Post,
  type Rule,
  type LinkState,
} from './studioApi';
import { Badge, Icon, MediaThumb } from './StudioParts';

export function Accounts({ scope }: { scope: string }) {
  const [action, busy] = useState(''),
    [error, fail] = useState(''),
    [message, notify] = useState('');
  const [target, select] = useState('');
  const query = useQuery({
    queryKey: ['social', scope, 'links'],
    queryFn: studio.connections,
    gcTime: 0,
    retry: 1,
  });
  const state = query.data;
  async function perform(code: string, execute: () => Promise<LinkState | { url: string }>) {
    if (action) return;
    busy(code);
    fail('');
    notify('');
    const tab = code === 'link' ? window.open('about:blank', '_blank') : null;
    if (tab) tab.opener = null;
    try {
      if (code === 'link' && !tab) throw Error('Allow pop-ups to connect this account.');
      const result = await execute();
      if ('url' in result) {
        if (!tab || new URL(result.url).origin !== 'https://profile.ayrshare.com')
          throw Error('Could not open a verified account link.');
        tab.location.replace(result.url);
        notify('Finish linking in the new tab, then refresh accounts here.');
      } else {
        await query.refetch();
        notify(
          code === 'refresh'
            ? 'Accounts refreshed.'
            : 'Account disconnected. Pending direct posts to it will stop.',
        );
      }
    } catch (e) {
      tab?.close();
      fail(describeError(e));
    } finally {
      busy('');
      select('');
    }
  }
  const current = state?.accounts.find((a) => a.channel === target);
  return (
    <section className="ss-page">
      <div className="ss-lead">
        <div>
          <h1>Accounts and permissions</h1>
          <p>Connect a profile to schedule posts, or export a file to finish in the original app.</p>
        </div>
        <button
          className="ss-btn"
          disabled={!state?.configured || !!action}
          onClick={() => perform('refresh', studio.refresh)}
        >
          {action === 'refresh' ? 'Checking…' : 'Refresh accounts'}
        </button>
      </div>
      {query.error && (
        <button className="ss-error" onClick={() => query.refetch()}>
          Accounts unavailable. Retry
        </button>
      )}
      {error && (
        <p className="ss-error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="ss-note" role="status">
          {message}
        </p>
      )}
      {state && !state.configured && (
        <p className="ss-note">
          Direct connections are currently off. You can still create posts, download files and set
          sharing reminders.
        </p>
      )}
      <div className="ss-grid">
        {Object.entries(names).map(([code, name]) => {
          const a = state?.accounts.find((x) => x.channel === code),
            canLink = state?.channels.includes(code);
          return (
            <button
              className="ss-card ss-channel"
              key={code}
              onClick={() => select(code)}
              disabled={!!action}
            >
              <span className="ss-flex">
                <Badge code={code} />
                <strong>{name}</strong>
              </span>
              <p>{a?.label || description[code]}</p>
              <span className={'ss-tag ' + (a ? 'published' : canLink ? 'scheduled' : '')}>
                {a ? 'Manage account' : canLink ? 'Connect' : 'Finish in app'}
              </span>
            </button>
          );
        })}
      </div>
      <div className="ss-hint ss-between">
        <span className="ss-flex">
          <Icon name="Download" />
          Posting somewhere else? Download the design and caption from the editor.
        </span>
        <Link to={root}>Create a post</Link>
      </div>
      <Dialog
        open={!!target}
        onOpenChange={(v) => {
          if (!v) select('');
        }}
      >
        <DialogContent className="ss-shell">
          <DialogTitle>{names[target]}</DialogTitle>
          <DialogDescription>{description[target]}</DialogDescription>
          {current ? (
            <>
              <strong>{current.label}</strong>
              <p>
                Disconnecting stops future direct posts to this account. Already published content stays
                where it is.
              </p>
              <button
                className="ss-btn"
                disabled={!!action}
                onClick={() => perform('disconnect', () => studio.disconnect(current.id))}
              >
                Disconnect account
              </button>
            </>
          ) : state?.channels.includes(target) ? (
            <>
              <p>
                Authorize only your intended profile through Ayrshare. No post will be sent during setup.
              </p>
              <button
                className="ss-btn primary"
                disabled={!!action}
                onClick={() => perform('link', () => studio.link(target))}
              >
                Continue to Ayrshare
              </button>
            </>
          ) : (
            <>
              <p>
                Choose this channel during review to save a reminder. Download the media and copy the
                caption from your calendar, then share in {names[target]}.
              </p>
              <Link className="ss-btn primary" to={root}>
                Create a post
              </Link>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

export function Calendar({
  posts,
  refresh,
  loadOlder,
  busyLoading,
}: {
  posts: Post[];
  refresh: () => unknown;
  loadOlder?: () => unknown;
  busyLoading?: boolean;
}) {
  const [params] = useSearchParams();
  const initial = new Date(params.get('date') || Date.now());
  const [pivot, setDate] = useState(Number.isFinite(initial.getTime()) ? initial : new Date()),
    [filter, choose] = useState(''),
    [history, showAll] = useState(false),
    [id, select] = useState('');
  const [pending, busy] = useState(false),
    [error, fail] = useState(''),
    [copied, copy] = useState(false);
  const days = weekDates(pivot),
    selected = posts.find((p) => p.id === id);
  const filtered = posts.filter((p) => !filter || p.channel === filter);
  async function act(fn: () => Promise<unknown>, close = true) {
    busy(true);
    fail('');
    try {
      await fn();
      if (close) {
        await refresh();
        select('');
      }
    } catch (e) {
      fail(describeError(e));
    } finally {
      busy(false);
    }
  }
  function tile(p: Post) {
    const time = new Date(p.scheduledAt);
    return (
      <button
        className="ss-card ss-slot"
        onClick={() => {
          select(p.id);
          fail('');
          copy(false);
        }}
        key={p.id}
      >
        <span className="ss-visual">
          <MediaThumb id={p.assetIds[0]} video={p.format === 'reel'} />
        </span>
        <small>
          {history && time.toLocaleDateString() + ' · '}
          {time.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
        </small>
        <strong>{p.title}</strong>
        <span className="ss-flex">
          <Badge code={p.channel} />
          {names[p.channel]}
        </span>
        <b className={'ss-tag ' + p.status}>{status[p.status] || p.status}</b>
      </button>
    );
  }
  return (
    <section className="ss-page">
      <div className="ss-lead">
        <div>
          <h1>Content calendar</h1>
          <p>
            {history
              ? 'Recent activity'
              : days[0].toLocaleDateString() + ' – ' + days[6].toLocaleDateString()}{' '}
            · {timezone()}
          </p>
        </div>
        <div className="ss-flex">
          {!history && (
            <>
              <button
                className="ss-btn"
                aria-label="Previous week"
                onClick={() => {
                  const d = new Date(pivot);
                  d.setDate(d.getDate() - 7);
                  setDate(d);
                }}
              >
                ‹
              </button>
              <button
                className="ss-btn"
                aria-label="Next week"
                onClick={() => {
                  const d = new Date(pivot);
                  d.setDate(d.getDate() + 7);
                  setDate(d);
                }}
              >
                ›
              </button>
              <button className="ss-btn" onClick={() => setDate(new Date())}>
                Today
              </button>
            </>
          )}
          <Link className="ss-btn primary" to={root}>
            + Create post
          </Link>
        </div>
      </div>
      <div className="ss-card">
        <div className="ss-tools ss-flex">
          {loadOlder && (
            <button className="ss-btn" disabled={busyLoading} onClick={loadOlder}>
              Load earlier posts
            </button>
          )}
          <button onClick={() => refresh()}>Refresh</button>
          <select aria-label="Channel" value={filter} onChange={(e) => choose(e.target.value)}>
            <option value="">All channels</option>
            {Object.entries(names).map(([c, n]) => (
              <option key={c} value={c}>
                {n}
              </option>
            ))}
          </select>
          <select
            aria-label="Calendar view"
            value={history ? 'all' : 'week'}
            onChange={(e) => showAll(e.target.value === 'all')}
          >
            <option value="week">Week</option>
            <option value="all">Recent activity</option>
          </select>
        </div>
        {history ? (
          <div className="ss-grid ss-pad">
            {filtered.length ? filtered.map(tile) : <p>No posts yet.</p>}
          </div>
        ) : (
          <div className="ss-week">
            {days.map((day) => (
              <div
                key={day.getTime()}
                className={day.toDateString() === new Date().toDateString() ? 'today' : ''}
              >
                <h3>{day.toLocaleDateString([], { weekday: 'short', day: 'numeric' })}</h3>
                {filtered
                  .filter((p) => new Date(p.scheduledAt).toDateString() === day.toDateString())
                  .map(tile)}
              </div>
            ))}
          </div>
        )}
      </div>
      <Dialog
        open={!!selected}
        onOpenChange={(v) => {
          if (!v) select('');
        }}
      >
        <DialogContent className="ss-shell">
          <DialogTitle>{selected?.title}</DialogTitle>
          <DialogDescription>
            {selected && names[selected.channel]} · {selected && status[selected.status]}
          </DialogDescription>
          {selected && (
            <div className="ss-scroll ss-stack">
              <p>
                {new Date(selected.scheduledAt).toLocaleString()} · {timezone()} · Version{' '}
                {selected.version}
              </p>
              {selected.mode === 'direct' && selected.channel === 'tiktok' && (
                <p>Finish publishing your draft in the TikTok inbox.</p>
              )}
              {selected.status === 'unknown' && (
                <p>Confirm the post on the selected account before trying again to avoid duplicates.</p>
              )}
              {selected.error && <p className="ss-error">{selected.error}</p>}
              <p style={{ whiteSpace: 'pre-wrap' }}>{selected.caption}</p>
              {selected.caption && (
                <button
                  className="ss-btn"
                  onClick={() =>
                    act(async () => {
                      await navigator.clipboard.writeText(selected.caption);
                      copy(true);
                    }, false)
                  }
                >
                  {copied ? 'Copied' : 'Copy caption'}
                </button>
              )}
              {selected.altText && <p>Image description · {selected.altText}</p>}
              {selected.receiptId && <p>Receipt · {selected.receiptId}</p>}
              {selected.receiptUrl?.startsWith('https://') && (
                <a target="_blank" rel="noopener noreferrer" href={selected.receiptUrl}>
                  View post ↗
                </a>
              )}
              {selected.assetIds.map((id, i) => (
                <button
                  key={id}
                  disabled={pending}
                  className="ss-btn"
                  onClick={() =>
                    act(async () => {
                      const blob = await studio.asset(id);
                      saveFile(
                        blob,
                        'social-' + (i + 1) + (blob.type.includes('video') ? '.mp4' : '.jpg'),
                      );
                    }, false)
                  }
                >
                  Download media {i + 1}
                </button>
              ))}
              {selected.status === 'manual_ready' && (
                <button
                  className="ss-btn primary"
                  disabled={pending}
                  onClick={() => act(() => studio.complete(selected.id))}
                >
                  I shared this manually
                </button>
              )}
              {(selected.status === 'scheduled' ||
                (selected.status === 'manual_ready' && selected.mode === 'manual')) && (
                <button
                  disabled={pending}
                  className="ss-btn"
                  onClick={() => act(() => studio.cancel(selected.id))}
                >
                  Cancel {selected.mode === 'manual' ? 'reminder' : 'post'}
                </button>
              )}
              <Link to={root + '/designs/' + selected.designId}>Open latest design</Link>
              {error && (
                <p className="ss-error" role="alert">
                  {error}
                </p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
export function Automations({ scope }: { scope: string }) {
  const query = useQuery({
    queryKey: ['social', scope, 'rule'],
    queryFn: studio.rule,
    gcTime: 0,
    retry: 1,
  });
  const drafts = useQuery({
    queryKey: ['social', scope, 'drafts'],
    queryFn: () => studio.designs(),
    gcTime: 0,
    retry: 1,
  });
  const [rule, change] = useState<Rule>(),
    [saving, busy] = useState(false),
    [error, fail] = useState(''),
    [message, notify] = useState('');
  const saved = query.data;
  const data =
    rule ??
    (saved?.expiresAt
      ? saved
      : ({
          enabled: false,
          format: 'carousel',
          document: {
            eyebrow: 'Just listed',
            caption: 'Explore {address} in {city}. Get in touch for a tour.',
          },
          timezone: timezone(),
          expiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
        } as Rule));
  const edit = (partial: Partial<Rule>) => {
    change({ ...data, ...partial });
    notify('');
  };
  const save = async (enabled: boolean) => {
    busy(true);
    fail('');
    try {
      const expiresAt = enabled ? scheduleDate(localInput(new Date(data.expiresAt))) : data.expiresAt;
      const result = await studio.setRule({
        enabled,
        format: data.format,
        document: data.document,
        timezone: timezone(),
        expiresAt,
      });
      change(result);
      await query.refetch();
      notify(enabled ? 'New deliveries will create drafts for your review.' : 'Automation paused.');
    } catch (e) {
      fail(describeError(e));
    } finally {
      busy(false);
    }
  };
  return (
    <section className="ss-page">
      <div className="ss-lead">
        <div>
          <h1>Automations</h1>
          <p>Turn newly delivered listing photos into drafts for review.</p>
        </div>
      </div>
      {query.error ? (
        <button onClick={() => query.refetch()}>Retry loading rule</button>
      ) : query.isLoading ? (
        <p>Loading…</p>
      ) : (
        <div className="ss-split">
          <div className="ss-card ss-pad ss-stack">
            <h2>Your rule</h2>
            <div className="ss-selected ss-flex">
              <Icon name="Camera" />
              Photo delivery <b className="ss-tag">{saved?.enabled ? 'Active' : 'Paused'}</b>
            </div>
            <h3>Waiting for approval</h3>
            {drafts.data
              ?.filter((d) => 'automated' in d.document)
              .map((d) => (
                <Link className="ss-listing" key={d.id} to={root + '/designs/' + d.id}>
                  <span className="ss-tile">
                    <MediaThumb id={d.assetIds[0]} />
                  </span>
                  {d.title} · Review
                </Link>
              ))}
            {!drafts.data?.some((d) => 'automated' in d.document) && <p>No drafts waiting.</p>}
          </div>
          <div className="ss-card ss-pad ss-stack">
            <h2>When new photos are delivered</h2>
            <label>
              Prepare a draft
              <select
                value={data.format}
                onChange={(e) => edit({ format: e.target.value as Rule['format'] })}
              >
                {['image', 'carousel', 'story', 'reel'].map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
            <label>
              Heading
              <input
                value={data.document.eyebrow}
                maxLength={130}
                onChange={(e) => edit({ document: { ...data.document, eyebrow: e.target.value } })}
              />
            </label>
            <label>
              Caption template
              <textarea
                rows={4}
                maxLength={10000}
                value={data.document.caption}
                onChange={(e) => edit({ document: { ...data.document, caption: e.target.value } })}
              />
              <small>
                Use {'{address}'} or {'{city}'} for listing details.
              </small>
            </label>
            <label>
              Stop creating drafts · {timezone()}
              <input
                type="datetime-local"
                value={data.expiresAt ? localInput(new Date(data.expiresAt)) : ''}
                onChange={(e) => edit({ expiresAt: e.target.value })}
              />
            </label>
            <div className="ss-note ss-flex">
              <Icon name="CircleCheck" />
              Every draft waits for your review. Choose its channels and schedule when you approve it.
            </div>
            <div className="ss-flex">
              {saved?.enabled && (
                <button className="ss-btn" disabled={saving} onClick={() => save(false)}>
                  Pause rule
                </button>
              )}
              <button
                disabled={saving || !data.expiresAt}
                className="ss-btn primary"
                onClick={() => save(true)}
              >
                {saved?.enabled ? 'Save rule' : 'Enable rule'}
              </button>
            </div>
            {error && (
              <p role="alert" className="ss-error">
                {error}
              </p>
            )}
            {message && <p role="status">{message}</p>}
          </div>
        </div>
      )}
    </section>
  );
}
