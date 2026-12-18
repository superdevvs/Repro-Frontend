import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { renderBlob } from './render';
import { isVideoDesign, type SocialDesign } from './editorModel';
import {
  describeError,
  root,
  studio,
  timezone,
  names,
  localInput,
  scheduleDate,
  type Saved,
  type Intent,
  type Destination,
} from './studioApi';
import { Badge, Icon } from './StudioParts';

type Choice = { connectionId?: string; caption?: string; options?: Record<string, string> };
type Pending = { intent: Intent; key: string };
type Settings = {
  targets: Record<string, Choice>;
  caption: string;
  alt: string;
  date: string;
  later: boolean;
};
function storedSettings(key: string): Settings | undefined {
  try {
    return JSON.parse(sessionStorage.getItem(key) || 'null') ?? undefined;
  } catch {
    return undefined;
  }
}
export function Review({
  scope,
  design,
  row,
  onBack,
}: {
  scope: string;
  design: SocialDesign;
  row: Saved;
  onBack: () => void;
}) {
  const accounts = useQuery({
    queryKey: ['social', scope, 'links'],
    queryFn: studio.connections,
    gcTime: 0,
  });
  const channels = useQuery({
    queryKey: ['social', scope, 'channels'],
    queryFn: studio.channels,
    gcTime: 0,
  });
  const nav = useNavigate(),
    queries = useQueryClient();
  const settingsKey = 'social-review:' + scope + ':' + row.id;
  const confirmationKey = 'social-confirm:' + scope + ':' + row.id;
  const [prev] = useState(() => storedSettings(settingsKey));
  const [unresolved, flag] = useState(() => localStorage.getItem(confirmationKey));
  const [targets, setTargets] = useState<Record<string, Choice>>(prev?.targets ?? {}),
    [caption, write] = useState(prev?.caption ?? design.postCaption ?? ''),
    [alt, describe] = useState(prev?.alt ?? design.scenes[design.cover]?.alt ?? '');
  const [later, schedule] = useState(prev?.later ?? true),
    [date, setDate] = useState(prev?.date ?? localInput(new Date(Date.now() + 3600000))),
    [approved, consent] = useState(false);
  const [error, fail] = useState(''),
    [progress, setProgress] = useState(''),
    [page, show] = useState(design.cover),
    [preview, see] = useState('');
  const [retry, pending] = useState<Pending>(),
    lock = useRef(false),
    cancel = useRef<AbortController>();
  const video = isVideoDesign(design),
    destinations = Object.keys(targets),
    direct = destinations.filter((c) => targets[c].connectionId);
  const valid = direct.every(
    (code) =>
      accounts.data?.accounts.some(
        (a) =>
          a.id === targets[code].connectionId && a.channel === code && a.formats.includes(design.format),
      ) && channels.data?.some((c) => c.code === code && c.direct),
  );
  useEffect(() => {
    if (!valid) consent(false);
  }, [valid]);
  useEffect(() => {
    try {
      sessionStorage.setItem(settingsKey, JSON.stringify({ targets, caption, alt, date, later }));
    } catch {
      fail('Keep this tab open. Settings could not be saved in your browser.');
    }
  }, [settingsKey, targets, caption, alt, date, later]);
  const enabled = !!approved && valid && destinations.length > 0 && !progress && !unresolved;
  async function reconcile() {
    if (!unresolved) return;
    try {
      const existing = await studio.receipts(unresolved);
      if (existing.length) {
        localStorage.removeItem(confirmationKey);
        sessionStorage.removeItem(settingsKey);
        await queries.invalidateQueries({ queryKey: ['social', scope, 'posts'] });
        nav(root + '/calendar?date=' + encodeURIComponent(existing[0].scheduledAt), { replace: true });
      } else {
        // Keep the same key across a reload. If an older request wins the race,
        // server-side idempotency rejects the changed body instead of double posting.
        flag(null);
        consent(false);
        fail('No matching receipt yet. Review again to continue using the same approval key.');
      }
    } catch (e) {
      fail(describeError(e));
    }
  }
  function mark(channel: string, value?: Choice) {
    const next = { ...targets };
    if (value) next[channel] = value;
    else delete next[channel];
    setTargets(next);
    consent(false);
  }
  useEffect(() => () => cancel.current?.abort(), []);
  useEffect(() => {
    const controller = new AbortController();
    let url: string | undefined;
    see('');
    renderBlob(design, { index: page, type: 'image/jpeg', signal: controller.signal })
      .then((file) => {
        if (!controller.signal.aborted) {
          url = URL.createObjectURL(file);
          see(url);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(describeError(e));
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [design, page]);
  async function submit() {
    if (lock.current || (!enabled && !retry)) return;
    lock.current = true;
    fail('');
    const controller = new AbortController();
    cancel.current = controller;
    let snapshot = retry;
    try {
      if (!snapshot) {
        const at = later ? scheduleDate(date) : null;
        if (at && Date.parse(at) > Date.now() + 90 * 86400000)
          throw Error('Choose a date within the next 90 days.');
        const count = video ? 1 : design.scenes.length,
          assetIds: string[] = [];
        for (let i = 0; i < count; i++) {
          setProgress('Rendering ' + (i + 1) + ' of ' + count);
          const blob = await renderBlob(design, {
            index: i,
            signal: controller.signal,
            onProgress: (v) => setProgress('Rendering ' + Math.round(((i + v) / count) * 100) + '%'),
          });
          if (blob.size > (direct.length ? 30000000 : 150 * 1024 * 1024))
            throw Error(
              direct.length
                ? 'Use a shorter video or a manual reminder for files over 30 MB.'
                : 'Export is larger than 150 MB. Shorten the video and try again.',
            );
          controller.signal.throwIfAborted();
          const ext = video ? 'mp4' : 'jpg';
          setProgress('Saving file ' + (i + 1) + ' of ' + count);
          const saved = await studio.upload(
            new File([blob], 'post-' + i + '.' + ext, { type: blob.type }),
          );
          assetIds.push(saved.id);
        }
        const picks: Destination[] = destinations.map((channel) => {
          const t = targets[channel];
          return {
            channel,
            connectionId: t.connectionId,
            mode: t.connectionId ? 'direct' : 'manual',
            caption: t.caption ?? caption,
            altText: alt,
            assetIds,
            options: t.connectionId ? t.options : undefined,
          };
        });
        if (at) scheduleDate(date);
        snapshot = {
          key: localStorage.getItem(confirmationKey) || crypto.randomUUID(),
          intent: {
            designId: row.id,
            version: row.version,
            approved: true,
            rightsConfirmed: true,
            timezone: timezone(),
            scheduledAt: at || new Date().toISOString(),
            destinations: picks,
          },
        };
      }
      controller.signal.throwIfAborted();
      if (!valid) throw Error('The selected account changed. Check the calendar and review again.');
      localStorage.setItem(confirmationKey, snapshot.key);
      setProgress('Confirming…');
      const created = await studio.schedule(snapshot.intent, snapshot.key);
      if (created.length !== snapshot.intent.destinations.length)
        throw Error('Some destinations were not confirmed.');
      localStorage.removeItem(confirmationKey);
      sessionStorage.removeItem(settingsKey);
      await queries.invalidateQueries({ queryKey: ['social', scope, 'posts'] });
      nav(root + '/calendar?date=' + encodeURIComponent(snapshot.intent.scheduledAt), { replace: true });
    } catch (e) {
      const code = (e as { response?: { status: number } }).response?.status;
      if (snapshot && code === 409) {
        pending(undefined);
        flag(snapshot.key);
        fail(describeError(e));
      } else if (snapshot && (!code || code >= 500)) {
        pending(snapshot);
        fail(
          'The response was interrupted. Check the calendar or confirm the same request again. No new approval will be created.',
        );
      } else {
        if (snapshot && localStorage.getItem(confirmationKey) === snapshot.key)
          localStorage.removeItem(confirmationKey);
        pending(undefined);
        fail(describeError(e));
      }
    } finally {
      lock.current = false;
      setProgress('');
    }
  }
  return (
    <section className="ss-page">
      <div className="ss-lead">
        <div>
          <h1>Review and schedule</h1>
          <p>
            {row.title} · Version {row.version}
          </p>
        </div>
        <button className="ss-btn" onClick={onBack} disabled={!!progress || !!retry}>
          <Icon name="ArrowLeft" />
          Edit design
        </button>
      </div>
      {unresolved && (
        <div className="ss-note ss-stack" role="status">
          Check the previous approval before scheduling another post.
          <button className="ss-btn" onClick={reconcile}>
            Check existing receipt
          </button>
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="ss-review"
      >
        <fieldset className="ss-card ss-pad ss-stack" disabled={!!progress || !!retry || !!unresolved}>
          <div className="ss-between">
            <h2>Share on</h2>
            <Link to={root + '/accounts'}>Manage accounts</Link>
          </div>
          <p>
            Each channel starts as a manual reminder. Select a connected profile to send it
            automatically.
          </p>
          {channels.error && <p className="ss-error">Could not load destinations.</p>}
          <div className="ss-choices">
            {channels.data?.map(({ code, name }) => (
              <button
                type="button"
                key={code}
                aria-pressed={!!targets[code]}
                onClick={() => mark(code, targets[code] ? undefined : {})}
              >
                <Badge code={code} />
                {name}
              </button>
            ))}
          </div>
          <label>
            Caption
            <textarea
              value={caption}
              rows={4}
              maxLength={10000}
              onChange={(e) => {
                write(e.target.value);
                consent(false);
              }}
            />
            <small>{caption.length} characters</small>
          </label>
          <label>
            Image description
            <textarea
              rows={2}
              value={alt}
              maxLength={2000}
              onChange={(e) => {
                describe(e.target.value);
                consent(false);
              }}
            />
            <small>Included in the handoff and sent for single Instagram and LinkedIn images.</small>
          </label>
          {destinations.map((code) => {
            const value = targets[code],
              account = accounts.data?.accounts.find(
                (a) => a.channel === code && a.formats.includes(design.format),
              );
            const canSend =
              !!account &&
              (!value.connectionId || value.connectionId === account.id) &&
              channels.data?.find((c) => c.code === code)?.direct;
            const opt = (key: string, v: string) =>
              mark(code, { ...value, options: { ...value.options, [key]: v } });
            return (
              <div key={code} className="ss-selected ss-stack">
                <strong>{names[code]}</strong>
                <select
                  aria-label={names[code] + ' delivery'}
                  value={value.connectionId || ''}
                  onChange={(e) =>
                    mark(code, {
                      ...value,
                      connectionId: e.target.value || undefined,
                      options: undefined,
                    })
                  }
                >
                  <option value="">Manual reminder · finish in app</option>
                  {canSend && (
                    <option value={account.id}>
                      {code === 'tiktok'
                        ? 'Send draft to TikTok inbox'
                        : code === 'snapchat' && design.format === 'reel'
                          ? 'Post to Spotlight'
                          : 'Publish automatically'}{' '}
                      · {account.label}
                    </option>
                  )}
                </select>
                {value.connectionId && !canSend && (
                  <p className="ss-error">
                    Account unavailable. Remove this channel or switch to manual.
                  </p>
                )}
                {value.connectionId && (
                  <>
                    {['youtube', 'reddit'].includes(code) && (
                      <label>
                        Post title
                        <input
                          required
                          value={value.options?.title || ''}
                          maxLength={100}
                          onChange={(e) => opt('title', e.target.value)}
                        />
                      </label>
                    )}
                    {code === 'youtube' && (
                      <>
                        <label>
                          Visibility
                          <select
                            required
                            value={value.options?.privacy || ''}
                            onChange={(e) => opt('privacy', e.target.value)}
                          >
                            <option value="">Choose visibility</option>
                            <option value="private">Private</option>
                            <option value="unlisted">Unlisted</option>
                            <option value="public">Public</option>
                          </select>
                        </label>
                        <label>
                          Audience
                          <select
                            required
                            value={value.options?.audience || ''}
                            onChange={(e) => opt('audience', e.target.value)}
                          >
                            <option value="">Choose audience</option>
                            <option value="kids">Made for kids</option>
                            <option value="adults">Not made for kids</option>
                          </select>
                        </label>
                      </>
                    )}
                    {code === 'reddit' && (
                      <label>
                        Subreddit
                        <input
                          required
                          pattern="[A-Za-z0-9_]{2,21}"
                          onChange={(e) => opt('subreddit', e.target.value)}
                        />
                      </label>
                    )}
                    {code === 'pinterest' && (
                      <label>
                        Board ID
                        <input
                          required
                          pattern="[0-9]{1,40}"
                          onChange={(e) => opt('boardId', e.target.value)}
                        />
                      </label>
                    )}
                    {code === 'tiktok' && <p>Finish and publish in your TikTok inbox.</p>}
                  </>
                )}
                <details>
                  <summary>Customize {names[code]} caption</summary>
                  <textarea
                    rows={3}
                    aria-label={names[code] + ' caption'}
                    maxLength={10000}
                    value={value.caption ?? caption}
                    onChange={(e) => mark(code, { ...value, caption: e.target.value })}
                  />
                </details>
              </div>
            );
          })}
          <h2>When to share</h2>
          <div className="ss-kinds">
            <button
              type="button"
              aria-pressed={!later}
              onClick={() => {
                schedule(false);
                consent(false);
              }}
            >
              Next available run
            </button>
            <button
              type="button"
              aria-pressed={later}
              onClick={() => {
                schedule(true);
                consent(false);
              }}
            >
              <Icon name="CalendarClock" />
              Schedule
            </button>
          </div>
          {later && (
            <label>
              Local time · {timezone()}
              <input
                type="datetime-local"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  consent(false);
                }}
                required
              />
            </label>
          )}
          <label className="ss-consent">
            <input
              type="checkbox"
              required
              checked={approved}
              onChange={(e) => consent(e.target.checked)}
            />
            I have permission to share this media and approve this version, timing and the destinations
            shown.
          </label>
        </fieldset>
        <div className="ss-card ss-pad ss-stack ss-proof">
          <h2>Post preview</h2>
          {preview ? (
            <img src={preview} className="ss-preview" alt={alt || 'Rendered design'} />
          ) : (
            <p>Rendering preview…</p>
          )}
          {design.scenes.length > 1 && (
            <div className="ss-between">
              <button className="ss-btn" type="button" disabled={!page} onClick={() => show(page - 1)}>
                Previous
              </button>
              <small>
                {page + 1} / {design.scenes.length}
              </small>
              <button
                type="button"
                className="ss-btn"
                disabled={page === design.scenes.length - 1}
                onClick={() => show(page + 1)}
              >
                Next
              </button>
            </div>
          )}
          {!destinations.length && <p className="ss-words">{caption}</p>}
          {destinations.map((code) => (
            <div key={code}>
              <strong>
                {names[code]} ·{' '}
                {targets[code].connectionId
                  ? accounts.data?.accounts.find((a) => a.id === targets[code].connectionId)?.label ||
                    'Account unavailable'
                  : 'Manual reminder'}
              </strong>
              <p className="ss-words">{(targets[code].caption ?? caption) || 'No caption'}</p>
            </div>
          ))}
          <strong>
            {direct.length} automatic deliveries · {destinations.length - direct.length} reminders
          </strong>
          {error && (
            <p role="alert" className="ss-error">
              {error}
            </p>
          )}
          {retry && <Link to={root + '/calendar'}>Check calendar</Link>}
          <button
            className="ss-btn primary"
            type="submit"
            disabled={!!progress || !valid || !!unresolved || (!enabled && !retry) || !preview}
          >
            {progress ||
              (retry
                ? 'Confirm same request'
                : direct.length
                  ? 'Approve and schedule'
                  : 'Save sharing reminders')}
          </button>
        </div>
      </form>
    </section>
  );
}
