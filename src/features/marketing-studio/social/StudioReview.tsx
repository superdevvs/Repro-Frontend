import { useIsMobile } from '@/hooks/use-mobile';
import { useVideoBeta, VideoBetaNotice, VideoBetaPill } from '@/features/studio-video/VideoBeta';
import { CalendarDays, ChevronLeft, Pencil, Share2 } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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
import { EditorExport } from './EditorExport';
import { useMp4Support } from './useMp4Support';
import { takeTransferredVideo, transferredVideoExpiry } from './transferredVideo';
import { Badge, Icon } from './StudioParts';
import { canConnect } from './accountLinks';
import { sessionChanged, useStudioSession } from './useStudioSession';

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
type ReviewProps = {
  scope: string;
  design: SocialDesign;
  row: Saved;
  downloadedVideoExpiry?: () => number | undefined;
  takeDownloadedVideo?: () => Blob | undefined;
  onBack: () => void;
};
export function Review(props: ReviewProps) {
  const { scope, row } = props;
  return <Approval key={scope + ':' + row.id + ':' + row.version} {...props} />;
}
function Approval({ scope, design, row, downloadedVideoExpiry, takeDownloadedVideo, onBack }: ReviewProps) {
  const { locked } = useVideoBeta();
  const mp4 = useMp4Support(design);
  const [downloading, setDownloading] = useState(false);
  const mobile = useIsMobile();
  const [publishing, showPublishing] = useState(false);
  const { expired, current, check, run } = useStudioSession(scope);
  const accounts = useQuery({
    queryKey: ['social', scope, 'links'],
    queryFn: () => run(studio.connections),
    enabled: !expired,
    gcTime: 0,
  });
  const channels = useQuery({
    queryKey: ['social', scope, 'channels'],
    queryFn: () => run(studio.channels),
    enabled: !expired,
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
  const links = accounts.error ? undefined : accounts.data;
  function profiles(code: string) {
    if (!canConnect(links, code) || !channels.data?.some((c) => c.code === code && c.direct)) return [];
    return links?.accounts.filter((a) => a.channel === code && !a.disconnectPending) ?? [];
  }
  function selectedProfile(code: string) {
    return profiles(code).find(
      (a) => a.id === targets[code].connectionId && a.formats.includes(design.format),
    );
  }
  const valid =
    !channels.error &&
    destinations.every((code) =>
      targets[code].connectionId
        ? !!selectedProfile(code)
        : channels.data?.some((c) => c.code === code && c.manual),
    );
  useLayoutEffect(() => {
    if (valid) return;
    // Revocation is permanent for this attempt, even if the profile returns during rendering.
    cancel.current?.abort();
    consent(false);
    if (retry) {
      flag(retry.key);
      pending(undefined);
    }
  }, [valid, retry]);
  useEffect(() => {
    if (!current()) return;
    try {
      sessionStorage.setItem(settingsKey, JSON.stringify({ targets, caption, alt, date, later }));
    } catch {
      fail('Keep this tab open. Settings could not be saved in your browser.');
    }
  }, [settingsKey, targets, caption, alt, date, later, current]);
  // A matching MP4 or an interrupted approval needs no encoder. Only consume files on submit.
  const needsExistingVideo = video && (locked || mp4 === 'checking' || mp4 === 'unavailable');
  const needsCheck = needsExistingVideo && !retry && !unresolved && !progress;
  const readyUntil = needsCheck
    ? (transferredVideoExpiry(scope, row, design) ?? downloadedVideoExpiry?.())
    : undefined;
  const blocked = needsCheck && !readyUntil;
  const [, refresh] = useState(0);
  useEffect(() => {
    if (!readyUntil) return;
    const timer = setTimeout(() => refresh((n) => n + 1), Math.max(0, readyUntil - Date.now()));
    return () => clearTimeout(timer);
  }, [readyUntil]);
  useEffect(() => {
    if (blocked) consent(false);
  }, [blocked]);
  const enabled = !blocked && !!approved && valid && destinations.length > 0 && !progress && !unresolved;
  async function reconcile() {
    if (!unresolved || !current()) return;
    try {
      const existing = await run((signal) => studio.receipts(unresolved, signal));
      if (existing.length) {
        localStorage.removeItem(confirmationKey);
        sessionStorage.removeItem(settingsKey);
        await queries.invalidateQueries({ queryKey: ['social', scope, 'posts'] });
        check();
        nav(root + '/calendar?date=' + encodeURIComponent(existing[0].scheduledAt), { replace: true });
      } else {
        // Keep the same key across a reload. If an older request wins the race,
        // server-side idempotency rejects the changed body instead of double posting.
        flag(null);
        consent(false);
        fail('No matching receipt yet. Review again to continue using the same approval key.');
      }
    } catch (e) {
      if (current()) fail(describeError(e));
    }
  }
  function mark(channel: string, value?: Choice) {
    const next = { ...targets };
    if (value) next[channel] = value;
    else delete next[channel];
    setTargets(next);
    consent(false);
  }
  useEffect(() => {
    if (!current()) return;
    const controller = new AbortController();
    let url: string | undefined;
    see('');
    renderBlob(design, { index: page, type: 'image/jpeg', signal: controller.signal })
      .then((file) => {
        if (!controller.signal.aborted && current()) {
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
  }, [design, page, current]);
  async function submit() {
    if (lock.current || !current() || !valid || !approved || (!enabled && !retry)) return;
    lock.current = true;
    fail('');
    const controller = new AbortController();
    cancel.current = controller;
    const signal = AbortSignal.any([check(), controller.signal]);
    const verify = () => {
      check();
      signal.throwIfAborted();
    };
    let snapshot = retry;
    let replay = !!retry;
    try {
      if (!snapshot) {
        const at = later ? scheduleDate(date) : null;
        if (at && Date.parse(at) > Date.now() + 90 * 86400000)
          throw Error('Choose a date within the next 90 days.');
        const transferred = video ? takeTransferredVideo(scope, row, design) : undefined;
        const assetIds: string[] = transferred ? [transferred] : [];
        const count = video ? 1 : design.scenes.length;
        for (let i = assetIds.length; i < count; i++) {
          let blob = video ? takeDownloadedVideo?.() : undefined;
          if (!blob) {
            // An export can expire while the tab is backgrounded, before the timer runs.
            if (needsExistingVideo) {
              consent(false);
              return;
            }
            setProgress('Rendering ' + (i + 1) + ' of ' + count);
            blob = await renderBlob(design, {
              index: i,
              signal,
              onProgress: (v) => setProgress('Rendering ' + Math.round(((i + v) / count) * 100) + '%'),
            });
          }
          verify();
          if (blob.size > (direct.length ? 30000000 : 150 * 1024 * 1024))
            throw Error(
              direct.length
                ? 'Use a shorter video or a manual reminder for files over 30 MB.'
                : 'Export is larger than 150 MB. Shorten the video and try again.',
            );
          const ext = video ? 'mp4' : 'jpg';
          setProgress('Saving file ' + (i + 1) + ' of ' + count);
          const saved = await studio.upload(
            new File([blob], 'post-' + i + '.' + ext, { type: blob.type }),
            signal,
          );
          verify();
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
        const previousKey = localStorage.getItem(confirmationKey);
        replay = !!previousKey;
        snapshot = {
          key: previousKey || crypto.randomUUID(),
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
      verify();
      localStorage.setItem(confirmationKey, snapshot.key);
      setProgress('Confirming…');
      const created = await studio.schedule(snapshot.intent, snapshot.key, signal);
      verify();
      if (created.length !== snapshot.intent.destinations.length)
        throw Error('Some destinations were not confirmed.');
      localStorage.removeItem(confirmationKey);
      sessionStorage.removeItem(settingsKey);
      await queries.invalidateQueries({ queryKey: ['social', scope, 'posts'] });
      check();
      nav(root + '/calendar?date=' + encodeURIComponent(snapshot.intent.scheduledAt), { replace: true });
    } catch (e) {
      if (!current()) return;
      if (controller.signal.aborted) {
        if (snapshot) flag(snapshot.key);
        pending(undefined);
        fail('The selected account changed. Review your destinations again.');
        return;
      }
      const code = (e as { response?: { status: number } }).response?.status;
      // A rejected retry says nothing about whether the original request succeeded.
      if (snapshot && (code === 409 || (replay && code && code < 500))) {
        pending(undefined);
        consent(false);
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
      cancel.current = undefined;
      lock.current = false;
      setProgress('');
    }
  }
  if (expired) return <p role="alert">{sessionChanged}</p>;
  const videoNotice = blocked && (
    <div className="ss-note ss-stack">
      {!locked && mp4 === 'checking' ? (
        <p role="status">Checking MP4 support…</p>
      ) : (
        <>
          {locked ? (
            <VideoBetaNotice source="reels" />
          ) : (
            <p role="status">
              MP4 sharing is unavailable in this browser. Open your saved draft in Chrome or Edge to share with
              motion and sound.
            </p>
          )}
          <button type="button" className="ss-btn" onClick={() => setDownloading(true)}>
            {design.scenes.length > 1 ? 'Download stills' : 'Download cover'}
          </button>
          {downloading && (
            <div className="se-editor" style={{ display: 'contents' }}>
              <EditorExport
                design={design}
                index={page}
                title={row.title}
                isSessionCurrent={current}
                onClose={() => setDownloading(false)}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
  if (mobile && !publishing && !unresolved && !retry && !progress) {
    const name =
      design.format === 'carousel'
        ? 'Carousel'
        : design.format === 'story'
          ? 'Story'
          : design.format === 'reel'
            ? 'Video'
            : 'Post';
    function proceed(scheduled: boolean) {
      schedule(scheduled);
      consent(false);
      showPublishing(true);
    }
    return (
      <section className="ss-page ss-mobile-proof">
        <div className="sg-mobile-heading">
          <button aria-label="Back to editor" onClick={onBack}>
            <ChevronLeft />
          </button>
          <h1>{name} preview{video && <VideoBetaPill />}</h1>
          <button aria-label="Edit design" onClick={onBack}>
            <Pencil />
          </button>
        </div>
        {videoNotice}
        {preview ? (
          <button className="ss-mobile-art" onClick={onBack} aria-label="Edit artwork">
            <img src={preview} alt={alt || 'Rendered design'} />
          </button>
        ) : (
          <p role="status">{error || 'Rendering preview…'}</p>
        )}
        {design.scenes.length > 1 && (
          <div className="ss-between">
            <button className="ss-btn" disabled={!page} onClick={() => show(page - 1)}>
              Previous
            </button>
            <small>
              {page + 1} / {design.scenes.length}
            </small>
            <button
              className="ss-btn"
              disabled={page === design.scenes.length - 1}
              onClick={() => show(page + 1)}
            >
              Next
            </button>
          </div>
        )}
        <div className="ss-between">
          <h2>{row.title}</h2>
          <small>
            {design.width} × {design.height}
          </small>
        </div>
        <label>
          Caption
          <textarea
            rows={3}
            value={caption}
            maxLength={10000}
            onChange={(e) => {
              write(e.target.value);
              consent(false);
            }}
            placeholder="Write a caption…"
          />
        </label>
        {error && preview && (
          <p className="ss-error" role="alert">
            {error}
          </p>
        )}
        <div className="ss-proof-actions">
          <button className="ss-btn" disabled={!preview || blocked} onClick={() => proceed(false)}>
            <Share2 size={18} />
            Share
          </button>
          <button className="ss-btn primary" disabled={!preview || blocked} onClick={() => proceed(true)}>
            <CalendarDays size={18} />
            Schedule
          </button>
        </div>
      </section>
    );
  }
  return (
    <section className={'ss-page' + (mobile ? ' ss-mobile-schedule' : '')}>
      <div className="ss-lead">
        <div>
          <h1>Review and schedule{video && <VideoBetaPill />}</h1>
          <p>
            {row.title} · Version {row.version}
          </p>
        </div>
        <button
          className="ss-btn"
          onClick={mobile && !unresolved ? () => showPublishing(false) : onBack}
          disabled={!!progress || !!retry}
        >
          <Icon name="ArrowLeft" />
          {mobile && !unresolved ? 'Back to preview' : 'Edit design'}
        </button>
      </div>
      {videoNotice}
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
            Each channel starts as a manual reminder. For automatic delivery, choose one connected profile per
            channel where available.
          </p>
          {channels.error && <p className="ss-error">Could not load destinations.</p>}
          {accounts.error && (
            <p className="ss-note">
              Could not load connected profiles. Manual reminders are still available.
            </p>
          )}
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
            <small>Saved for manual sharing and sent with supported image posts.</small>
          </label>
          {destinations.map((code) => {
            const value = targets[code],
              linked = profiles(code),
              options = linked.filter((a) => a.formats.includes(design.format)),
              unavailable = value.connectionId && !selectedProfile(code);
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
                  {unavailable && (
                    <option value={value.connectionId} disabled>
                      Profile unavailable
                    </option>
                  )}
                  {options.map((account) => (
                    <option key={account.id} value={account.id}>
                      {code === 'tiktok' ? 'Send draft to TikTok inbox' : 'Publish automatically'} ·{' '}
                      {account.label}
                    </option>
                  ))}
                </select>
                {unavailable && (
                  <p className="ss-error">
                    Profile unavailable for this design. Choose another delivery option or remove this
                    channel.
                  </p>
                )}
                {!unavailable && linked.length > 0 && options.length === 0 && (
                  <small>Connected profiles do not support this format. Finish in {names[code]}.</small>
                )}
                {value.connectionId && !unavailable && (
                  <>
                    {code === 'youtube' && (
                      <>
                        <label>
                          Post title
                          <input
                            required
                            value={value.options?.title || ''}
                            maxLength={100}
                            onChange={(e) => opt('title', e.target.value)}
                          />
                        </label>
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
                    {code === 'pinterest' && (
                      <label>
                        Board ID
                        <input
                          required
                          pattern="[0-9]{1,40}"
                          value={value.options?.boardId || ''}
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
              disabled={blocked || !valid || !destinations.length}
              checked={approved}
              onChange={(e) => consent(e.target.checked)}
            />
            I have permission to share this media and approve this version, timing and the destinations shown.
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
                  ? selectedProfile(code)?.label || 'Profile unavailable'
                  : 'Manual reminder'}
                {code === 'tiktok' && selectedProfile(code) && ' · Inbox draft'}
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
