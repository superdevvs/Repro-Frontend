import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Check,
  ChevronLeft,
  ImagePlus,
  LoaderCircle,
  Sparkles,
} from 'lucide-react';
import { MediaPicker } from '@/components/studio/v4/MediaPicker';
import { useMediaQuery } from '@/hooks/use-media-query';
import { StudioImage } from '@/components/studio/v4/StudioImage';
import { findPreset, initialConfig } from '@/components/studio/v4/presets';
import type { V4Media, V4Workspace } from '@/components/studio/v4/types';
import {
  studioWorkspaceService as work,
  workspaceSources,
  type StudioWorkspaceSummary,
} from '@/services/studioWorkspaceService';
import { studioVideoService as video } from '@/features/studio-video/studioVideoService';
import type { VideoCatalog, VideoPrice, VideoFunding } from '@/features/studio-video/types';
import { describeError } from '../social/studioApi';
import { useStudioMedia } from '../media';
import { forgetShots, rememberShots, restoreShots } from './takeSetup';
import { OrderPresenter } from './OrderPresenter';
import { resolveHost } from './presenterPhoto';
import { PresenterControls, type Casting, type PresenterStep } from './PresenterControls';
import { defaultHost, presenterMotion, verticalById } from './verticals';
import './presenter.css';
import './presenter-mobile.css';
import { samples } from './recipes';
import { takeTimeline, type Recipe, type Source } from './reelModel';
import { ReelDialog } from './ReelDialog';

const dollars = (c: number) => '$' + (c / 100).toFixed(2);
const preset = findPreset('video-editor');
const empty: V4Media[] = [];

type Props = {
  recipe: Recipe;
  index: number;
  close: () => void;
  onClips: (start: number, clips: Source[]) => void;
  check: () => AbortSignal;
  casting?: Casting;
  onCastingChange?: (cast: Casting) => void;
  startWithPhotos?: boolean;
  setupKey?: string;
};
export function Takes({
  recipe,
  index,
  close,
  onClips,
  check,
  casting,
  onCastingChange,
  startWithPhotos,
  setupKey,
}: Props) {
  const card = verticalById.get(recipe.id);
  const mobile = useMediaQuery('(max-width: 767px)');
  const { selection, openMedia, provided } = useStudioMedia();
  const original = defaultHost(recipe.id);
  const [localCast, setLocalCast] = useState<Casting>(() => ({ host: original }));
  const cast = casting ?? localCast;
  const [step, setStep] = useState<PresenterStep>(() =>
    startWithPhotos ? 'scenes' : casting?.host ? 'style' : 'choose',
  );
  const setCast = (value: Casting) => {
    setLocalCast(value);
    onCastingChange?.(value);
  };
  const editCast = (value: Casting) => {
    setCast(value);
    request.current = crypto.randomUUID();
  };
  const [catalog, setCatalog] = useState<VideoCatalog | null>();
  const [jobs, setJobs] = useState<StudioWorkspaceSummary[]>([]);
  const [job, setJob] = useState<V4Workspace>();
  const presenter = mobile && !job && catalog?.creation?.enabled && step !== 'scenes';
  const [quote, setQuote] = useState<VideoPrice>();
  const [payment, setPayment] = useState<string>();
  const [photos, setPhotos] = useState<V4Media[]>([]);
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checkingPortrait, setCheckingPortrait] = useState(false);
  const [error, fail] = useState('');
  const [all, setAll] = useState(!!card);
  const [selected, setSelected] = useState<string[]>([]);
  // Only untouched directions follow the presenter. A user can intentionally clear a field.
  const [restored, setRestored] = useState(false);
  const [directions, setDirections] = useState<Record<number, string>>({});
  const prompts = recipe.shots.map((s, i) =>
    directions[i] ?? presenterMotion(
      s.motion ||
        'Move slowly toward the focal point. Keep the structure, dimensions and furnishings unchanged.',
      cast.host,
      recipe,
      i,
    ),
  );
  const request = useRef(crypto.randomUUID());
  const inFlight = useRef(false);
  const ai =
    catalog?.effects.filter(
      (e) =>
        e.renderMode === 'ai' &&
        !e.input?.referenceCount &&
        !e.input?.pathMinPoints &&
        !e.input?.label &&
        !e.input?.anchor &&
        !e.input?.endAnchor,
    ) || [];
  const indices = all ? recipe.shots.map((_, i) => i) : [index];
  const shotKey = setupKey && setupKey + ':' + indices.join(',');
  const active = job?.status === 'generating' || job?.status === 'preparing';
  // Older render-only jobs can be reopened for comparison but cannot deliver AI takes.
  const variant = job?.config.timeline?.variants[0];
  const canResume =
    variant?.name === 'Reel takes' &&
    variant.clips.length > 0 &&
    variant.clips.every(
      ({ effect }) =>
        effect &&
        ('prompt' in effect ? !!effect.prompt.trim() : ai.some((item) => item.slug === effect.preset)),
    );
  const clips =
    job?.status === 'completed'
      ? job.config.timeline?.variants
          .flatMap((v) => v.clips)
          .filter((c) => job.videoFiles?.clips?.[c.id]) || []
      : [];

  useEffect(() => {
    let alive = true;
    check();
    video
      .catalog()
      .then((c) => {
        if (!alive) return;
        setCatalog(c);
        setSelected(
          recipe.shots.map((s) =>
            !s.motion &&
            c.effects.some((e) => e.slug === samples[s.clip] && e.renderMode === 'ai' && !e.input)
              ? samples[s.clip]
              : '',
          ),
        );
      })
      .catch(() => {
        if (alive) setCatalog(null);
      });
    work
      .list()
      .then((list) => {
        if (alive) setJobs(list.filter((j) => j.presetId === 'video-editor'));
      })
      .catch(() => {
        if (alive) fail('Could not open your video library. Check your connection.');
      });
    return () => {
      alive = false;
    };
  }, [recipe, check]);
  useEffect(() => {
    if (!active || busy) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    let failures = 0;
    const poll = async () => {
      try {
        check();
        const fresh = await work.get(job.id);
        if (alive) {
          setJob(fresh);
          fail('');
        }
      } catch {
        if (!alive) return;
        failures++;
        if (failures <= 3) {
          fail('Connection interrupted. Checking this order again…');
          timer = setTimeout(poll, 5000 * failures);
        } else fail('We could not check this job. Refresh its status before starting another.');
      }
    };
    timer = setTimeout(poll, 5000);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [job, active, busy, check]);

  async function run(fn: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    fail('');
    try {
      check();
      await fn();
    } catch (e) {
      fail(describeError(e));
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }
  async function open(id: string) {
    const next = await work.get(id);
    check();
    setQuote(undefined);
    setPayment(undefined);
    setJob(next);
  }
  async function applySelection(input = selection) {
    const items =
      input.length === indices.length ? input : all ? [] : [input[index] || input[0]].filter(Boolean);
    if (items.length !== indices.length) throw Error('Choose one listing photo for each shot.');
    const media: V4Media[] = [];
    for (const item of items) {
      if (item.fileId) {
        media.push({
          id: 'file:' + item.fileId,
          fileId: item.fileId,
          shootId: item.shootId,
          name: item.name,
          url: item.url,
          thumbnailUrl: item.thumbnail,
          kind: 'image',
        });
      } else if (item.file) {
        const result = await workspaceSources.upload([item.file], preset.workflow);
        check();
        const m = result.accepted[0];
        if (!m || m.mediaType !== 'image')
          throw Error('The selected upload could not be added. Choose another photo.');
        media.push({
          id: 'upload:' + m.id,
          mediaRef: m.mediaRef,
          name: m.filename,
          kind: 'image',
          url: m.previewUrl || m.url,
          thumbnailUrl: m.previewUrl || m.url,
        });
      } else throw Error('Choose another photo or upload the original file.');
    }
    const previous = !photos.length && !Object.keys(directions).length
      ? restoreShots(shotKey, media, indices)
      : undefined;
    setRestored(!!previous);
    if (previous) setDirections(previous.directions);
    else if (Object.keys(directions).length) rememberShots(shotKey, media, directions);
    setPhotos(previous?.photos ?? media);
    request.current = crypto.randomUUID();
  }
  function movePhoto(i: number, delta: number) {
    const next = [...photos];
    [next[i], next[i + delta]] = [next[i + delta], next[i]];
    setPhotos(next);
    setRestored(false);
    rememberShots(shotKey, next, directions);
    request.current = crypto.randomUUID();
  }
  function choosePhotos() {
    if (!provided) {
      setPicker(true);
      return;
    }
    openMedia({
      min: indices.length,
      max: indices.length,
      selected: all ? selection.slice(0, indices.length) : selection.slice(index, index + 1),
      onApply: (items) => {
        setStep('scenes');
        void run(() => applySelection(items));
      },
    });
  }
  async function review() {
    if (photos.length !== indices.length || new Set(photos.map((p) => p.id)).size !== photos.length)
      throw Error('Choose a different listing photo for each shot.');
    const host = await resolveHost(cast, check());
    if (host !== cast.host) setCast({ ...cast, host });
    const input = takeTimeline(
      indices.map((i, j) => ({
        mediaId: photos[j].id,
        motion: prompts[i],
        preset: host ? undefined : selected[i],
        presenter: host,
      })),
    );
    const timeline = await video.validateTimeline(
      input,
      photos.map((p) => p.id),
    );
    check();
    const validated = timeline.variants[0]?.clips;
    if (
      !validated ||
      validated.length !== indices.length ||
      validated.some((clip, j) => {
        if (clip.mediaId !== photos[j].id || !clip.effect) return true;
        const accepted = 'presenter' in clip.effect && clip.effect.presenter;
        if (!host) return !!accepted;
        return (
          !accepted ||
          accepted.mode !== host.mode ||
          accepted.assetId !== host.assetId ||
          accepted.character !== host.character ||
          (Object.keys(host) as (keyof typeof host)[]).some(
            (key) => host[key] !== undefined && accepted[key] !== host[key],
          )
        );
      })
    )
      throw Error('The server could not confirm every shot and presenter. Nothing was ordered.');
    const config = {
      ...initialConfig(preset, photos),
      ratio: '9:16' as const,
      duration: indices.length * 5,
      timeline,
    };
    const draft = await work.create(
      { name: ('Takes · ' + recipe.name).slice(0, 100), presetId: preset.id, media: photos, config },
      request.current,
    );
    check();
    forgetShots(shotKey);
    setRestored(false);
    setJob(draft);
    setJobs((items) => [{ ...draft, mediaCount: photos.length }, ...items]);
    request.current = crypto.randomUUID();
    setQuote(await video.price(draft.id));
  }
  async function pay(id: string) {
    const link = await video.checkout(id);
    check();
    if (link) setPayment(link);
    else setJob(await work.get(id));
  }
  async function submit(funding?: VideoFunding) {
    const confirmed = quote;
    setQuote(undefined);
    const billing = confirmed.required
      ? { funding, expectedCents: confirmed.pricing.totalPriceCents }
      : undefined;
    let result: V4Workspace;
    try {
      result = await work.run(job.id, 'generate', {
        billing,
        ...(job.version != null
          ? { version: job.version, requestId: 'takes-' + job.id + '-' + job.version }
          : {}),
      });
    } catch (err) {
      // Reconcile the saved job before allowing another checkout.
      check();
      const fresh = await work.get(job.id);
      setJob(fresh);
      if (fresh.status === 'draft') throw err;
      return;
    }
    check();
    setJob(result);
    if (funding === 'card' && result.generation?.phase === 'payment') await pay(result.id);
  }
  function take(ids: string[], start: number) {
    onClips(
      start,
      ids.map((id, i) => ({
        kind: 'generated',
        id,
        workspace: job.id,
        name: job.name + ' · ' + (i + 1),
        duration: 5,
      })),
    );
  }
  if (picker)
    return (
      <MediaPicker
        open
        selected={photos.length ? photos : empty}
        preset={preset}
        onClose={() => setPicker(false)}
        onSelect={(items) => {
          if (items.length !== indices.length || items.some((m) => m.kind === 'video')) {
            fail('Select exactly ' + indices.length + ' photo' + (all ? 's' : '') + ' in shot order.');
            return;
          }
          request.current = crypto.randomUUID();
          fail('');
          setPhotos(items);
          setStep('scenes');
        }}
      />
    );
  return (
    <ReelDialog
      close={close}
      locked={busy}
      title={
        job
          ? 'Studio takes'
          : presenter
            ? step === 'choose'
              ? 'Choose presenter'
              : cast.host?.mode === 'portrait'
                ? 'Your portrait'
                : 'Customize presenter'
            : mobile
              ? 'Choose scenes'
              : 'Generate video takes'
      }
    >
      {!job ? (
        <>
          {!presenter && (
            <p>
              {recipe.name} · Choose a property photo for each shot in order. You can also reopen an earlier
              take below.
            </p>
          )}
          {catalog === undefined ? (
            <p>Checking video tools…</p>
          ) : !catalog?.creation?.enabled ? (
            <p className="rs-notice">
              AI video creation is unavailable right now. You can still upload a video in Replace.
            </p>
          ) : (
            <>
              {!mobile || presenter ? (
                <PresenterControls
                  disabled={busy}
                  value={cast}
                  change={editCast}
                  onChecking={setCheckingPortrait}
                  original={original}
                  tag={card?.tag}
                  cover={card?.cover}
                  step={mobile ? step : undefined}
                  setStep={setStep}
                  next={photos.length ? () => setStep('scenes') : choosePhotos}
                  nextLabel={photos.length ? 'Review scenes' : 'Choose listing photos'}
                  title={recipe.name}
                />
              ) : (
                <button
                  className="vh-summary"
                  disabled={busy}
                  onClick={() => setStep(cast.host ? 'style' : 'choose')}
                >
                  <Camera />{' '}
                  {cast.host?.mode === 'character'
                    ? card?.tag
                    : cast.host?.mode === 'portrait'
                      ? 'My portrait'
                      : cast.host
                        ? cast.host.mode + ' host'
                        : 'No presenter'}{' '}
                  · Change
                </button>
              )}
              {!presenter && (
                <>
                  <div className="rs-row">
                    <button
                      disabled={busy}
                      aria-pressed={!all}
                      onClick={() => {
                        if (!all) return;
                        setAll(false);
                        setPhotos([]);
                      }}
                    >
                      Shot {index + 1}
                    </button>
                    <button
                      disabled={busy}
                      aria-pressed={all}
                      onClick={() => {
                        if (all) return;
                        setAll(true);
                        setPhotos([]);
                      }}
                    >
                      All {recipe.shots.length} shots
                    </button>
                    {selection.length > 0 && (!all || selection.length === indices.length) && (
                      <button disabled={busy} onClick={() => void run(applySelection)}>
                        Use selected media
                      </button>
                    )}
                    <button disabled={busy} className="rs-primary" onClick={choosePhotos}>
                      <ImagePlus /> {photos.length ? 'Change' : 'Choose'} photos
                    </button>
                  </div>
                  {restored && photos.length > 0 && (
                    <p role="status">Recovered scene edits for these photos. Review the presenter and directions.</p>
                  )}
                  <div className="rs-stack">
                    {indices.map((i, j) => {
                      const fx = ai.find((e) => e.slug === selected[i]);
                      return (
                        <div key={i} className="rs-box">
                          <div className="rs-row">
                            {photos[j] && (
                              <StudioImage
                                loading="eager"
                                width="60"
                                src={photos[j].thumbnailUrl}
                                alt={photos[j].name}
                              />
                            )}
                            <b>
                              {i + 1} · {recipe.shots[i].line || 'Untitled shot'}
                              {recipe.shots[i].room ? ' · ' + recipe.shots[i].room : ''}
                            </b>
                            {photos.length > 1 && (
                              <span className="rs-take-order">
                                <button
                                  aria-label={'Move photo ' + (j + 1) + ' earlier'}
                                  disabled={busy || !j}
                                  onClick={() => movePhoto(j, -1)}
                                >
                                  <ArrowUp size={15} />
                                </button>
                                <button
                                  aria-label={'Move photo ' + (j + 1) + ' later'}
                                  disabled={busy || j === photos.length - 1}
                                  onClick={() => movePhoto(j, 1)}
                                >
                                  <ArrowDown size={15} />
                                </button>
                              </span>
                            )}
                          </div>
                          {!cast.host && (
                            <select
                              disabled={busy}
                              aria-label={'Motion for shot ' + (i + 1)}
                              value={selected[i] || ''}
                              onChange={(e) => {
                                request.current = crypto.randomUUID();
                                setSelected((x) => x.map((s, k) => (i === k ? e.target.value : s)));
                              }}
                            >
                              <option value="">Custom camera direction</option>
                              {ai.map((e) => (
                                <option key={e.slug} value={e.slug}>
                                  {e.name}
                                </option>
                              ))}
                            </select>
                          )}
                          {fx && !cast.host ? (
                            <p>
                              {fx.sourceHint || fx.description}{' '}
                              {fx.illustrative ? 'Label as a visualization.' : ''}
                            </p>
                          ) : (
                            <textarea
                              aria-label={'Direction for shot ' + (i + 1)}
                              disabled={busy}
                              value={prompts[i]}
                              maxLength={300}
                              rows={2}
                              onChange={(e) => {
                                request.current = crypto.randomUUID();
                                const text = e.target.value;
                                const updated = { ...directions, [i]: text };
                                setRestored(false);
                                setDirections(updated);
                                rememberShots(shotKey, photos, updated);
                              }}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <p>
                    Each take is 5 seconds. Video generation is a separate order. Review its total before
                    starting.
                  </p>
                  <button
                    className="rs-primary"
                    disabled={
                      busy ||
                      checkingPortrait ||
                      (cast.host?.mode === 'portrait' && (!cast.file || !cast.host.consent)) ||
                      photos.length !== indices.length ||
                      indices.some((i) => (cast.host || !selected[i]) && !prompts[i]?.trim())
                    }
                    onClick={() => void run(review)}
                  >
                    <Sparkles /> Review video order
                  </button>
                </>
              )}
            </>
          )}
          {!presenter && jobs.length > 0 && (
            <>
              <h3>Saved video projects</h3>
              {jobs.map((j) => (
                <button disabled={busy} key={j.id} onClick={() => void run(() => open(j.id))}>
                  <Camera />
                  {j.name} · {j.status}
                </button>
              ))}
            </>
          )}
        </>
      ) : (
        <>
          <div className="rs-row">
            <button
              disabled={busy}
              onClick={() => {
                setJob(undefined);
                setQuote(undefined);
                setPayment(undefined);
                fail('');
              }}
            >
              <ChevronLeft /> Library
            </button>
            <b>{job.name}</b>
          </div>
          <p>
            {job.status} {active && ' · ' + (job.progress || 0) + '%'} · {job.media.length} photos
          </p>
          {job.status === 'draft' && canResume && <OrderPresenter clips={variant.clips} cast={cast} />}
          {job.status === 'draft' && !quote && !canResume && (
            <p>To create new takes, go back and choose the photos and camera movement for this reel.</p>
          )}
          {job.status === 'draft' && !quote && canResume && catalog?.creation?.enabled && (
            <button
              disabled={busy}
              onClick={() => void run(async () => setQuote(await video.price(job.id)))}
            >
              Check total
            </button>
          )}
          {quote &&
            (quote.required ? (
              quote.available ? (
                <>
                  <h3>Video order · {dollars(quote.pricing.totalPriceCents)}</h3>
                  <p>
                    Separate from your Robbie edit. Credit is reserved until the video finishes. Keep this
                    editor open during card checkout.
                  </p>
                  <div className="rs-row">
                    <button
                      disabled={busy || !quote.credits.available}
                      className="rs-primary"
                      onClick={() => void run(() => submit('credits'))}
                    >
                      Use editing credit · {dollars(quote.pricing.totalPriceCents)}
                    </button>
                    <button
                      disabled={busy || !quote.card.available}
                      onClick={() => void run(() => submit('card'))}
                    >
                      Pay by card
                    </button>
                  </div>
                  <p>Editing credit available · {dollars(quote.credits.availableCents)}</p>
                </>
              ) : (
                <p>Checkout is unavailable. Your video order is still a draft.</p>
              )
            ) : (
              <button className="rs-primary" disabled={busy} onClick={() => void run(() => submit())}>
                Generate takes
              </button>
            ))}
          {active && (
            <>
              <p>Reopen this project in Studio takes to check progress later.</p>
              {job.generation?.phase === 'payment' &&
                (payment ? (
                  <a href={payment} target="_blank" rel="noreferrer">
                    Open secure card checkout ↗
                  </a>
                ) : (
                  <button disabled={busy} onClick={() => void run(() => pay(job.id))}>
                    Get payment link
                  </button>
                ))}
              <div className="rs-row">
                <button disabled={busy} onClick={() => void run(() => open(job.id))}>
                  Refresh
                </button>
                <button
                  disabled={busy}
                  onClick={() => void run(async () => setJob(await work.run(job.id, 'cancel')))}
                >
                  Cancel generation
                </button>
              </div>
            </>
          )}
          {job.status === 'failed' && (
            <p role="alert">Creation failed. Review the original job in Listing Studio before retrying.</p>
          )}
          {job.status === 'completed' &&
            (!clips.length ? (
              <p>This project has no individual generated takes.</p>
            ) : (
              <>
                <p>
                  Check walls, proportions and listing details against the original. Disclose virtual
                  staging before sharing.
                </p>
                {clips.map((c, i) => (
                  <div className="rs-compare" key={c.id}>
                    <StudioImage
                      src={job.media.find((m) => m.id === c.mediaId)?.thumbnailUrl}
                      alt="Original photo"
                    />
                    <video controls playsInline muted preload="metadata" src={job.videoFiles.clips[c.id]} />
                    <button onClick={() => take([c.id], index)}>
                      <Check /> Use take {i + 1}
                    </button>
                  </div>
                ))}
                {clips.length === recipe.shots.length && clips.length > 1 && (
                  <button
                    className="rs-primary"
                    onClick={() =>
                      take(
                        clips.map((c) => c.id),
                        0,
                      )
                    }
                  >
                    Replace all shots
                  </button>
                )}
              </>
            ))}
        </>
      )}
      {busy && (
        <p role="status">
          <LoaderCircle className="animate-spin" /> Checking order…
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </ReelDialog>
  );
}
