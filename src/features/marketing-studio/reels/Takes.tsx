import { useEffect, useMemo, useRef, useState } from 'react';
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
import { useVideoBeta, VideoBetaNotice } from '@/features/studio-video/VideoBeta';
import type { VideoCatalog, VideoPrice, VideoFunding } from '@/features/studio-video/types';
import { describeError, type Listing } from '../social/studioApi';
import { useStudioMedia } from '../media';
import { forgetShots, rememberShots, restoreShots } from './takeSetup';
import { matchPhotos, matchesRoom, shootPhoto, useTakeOptions } from './takePhotos';
import { confirmedOrder, takeSources, useTakeDelivery } from './takeDelivery';
import {
  canFilmContinuous,
  completedMaster,
  continuousTimeline,
  independentPhotos,
  needsFloorplan,
  handFinishedMap,
  mapNotice,
  sameContinuousOrder,
  type Master,
} from './continuous';
import { ReelFloorplanPicker } from './ReelFloorplan';
import { useReelFloorplan } from './useReelFloorplan';
import { StaffJourney, StaffSceneStrip } from './StaffRemix';
import { TakeReview } from './takeReview';
import { OrderPresenter } from './OrderPresenter';
import { resolveHost } from './presenterPhoto';
import { PresenterControls, type Casting, type PresenterStep } from './PresenterControls';
import { defaultHost, presenterMotion, verticalById } from './verticals';
import './presenter.css';
import './presenter-mobile.css';
import './takes.css';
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
  onClips: (start: number, clips: Source[], master?: Master) => void;
  check: () => AbortSignal;
  casting?: Casting;
  onCastingChange?: (cast: Casting) => void;
  startWithPhotos?: boolean;
  setupKey?: string;
  autoAttach?: boolean;
  propertyCheck?: string;
  listing?: Listing;
  listingId?: string | null;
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
  autoAttach = false,
  propertyCheck,
  listing,
  listingId,
}: Props) {
  const { locked, tester } = useVideoBeta();
  const [scene, setScene] = useState(0);
  const card = verticalById.get(recipe.id);
  const mobile = useMediaQuery('(max-width: 767px)');
  const { selection, openMedia, provided, restoring } = useStudioMedia();
  const original = defaultHost(recipe.id);
  const [castOpen, setCastOpen] = useState(!startWithPhotos && !!original);
  const presenterPanel = useRef<HTMLDetailsElement>(null);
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
  const [quote, setQuote] = useState<VideoPrice>();
  const [payment, setPayment] = useState<string>();
  const [photos, setPhotos] = useState<V4Media[]>([]);
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checkingPortrait, setCheckingPortrait] = useState(false);
  const [error, fail] = useState('');
  const [all, setAll] = useState(autoAttach || (!!card && canFilmContinuous(recipe)));
  const supported = !!catalog?.creation?.continuousReel && canFilmContinuous(recipe);
  const continuous = all && supported;
  const needsPlan = needsFloorplan(recipe.id);
  // A temporarily unavailable master must never become six individually priced clips.
  const [separate, setSeparate] = useState(false);
  const tourUnavailable = all && canFilmContinuous(recipe) && !supported && !separate;
  const enabled = supported || (!tourUnavailable && !needsPlan && !!catalog?.creation?.enabled);
  const shoot = photos[0]?.shootId;
  const floorplans = useReelFloorplan(
    continuous && needsPlan && photos.every((photo) => photo.fileId && photo.shootId === shoot)
      ? shoot
      : undefined,
  );
  const plan = floorplans.current?.selected;
  const presenter = mobile && !job && enabled && step !== 'scenes';
  const [selected, setSelected] = useState<string[]>([]);
  // Only untouched directions follow the presenter. A user can intentionally clear a field.
  const [restored, setRestored] = useState(false);
  const [directions, setDirections] = useState<Record<number, string>>({});
  const prompts = recipe.shots.map(
    (s, i) =>
      directions[i] ??
      presenterMotion(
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
  const indices = useMemo(() => (all ? recipe.shots.map((_, i) => i) : [index]), [all, recipe.shots, index]);
  const shotKey = setupKey && setupKey + ':' + indices.join(',');
  const options = useTakeOptions(autoAttach && enabled && !restoring, selection, check, listing, listingId);
  const pool = useMemo(() => options.items.map(shootPhoto), [options.items]);
  const choices = continuous ? independentPhotos([...pool, ...photos]) : pool;
  const targetListing = listingId || listing?.id;
  const usableSelection =
    !autoAttach || !targetListing || selection.every((item) => item.listingId === targetListing);
  const delivery = useTakeDelivery(
    autoAttach ? JSON.stringify([shotKey, indices, targetListing, recipe]) : undefined,
    job,
    check,
    onClips,
  );
  const [suggested, setSuggested] = useState(false);
  useEffect(() => {
    if (job || busy || picker || photos.length || !pool.length) return;
    const previous = !Object.keys(directions).length && restoreShots(shotKey, pool, indices, continuous);
    const prepared = previous
      ? previous.photos
      : matchPhotos(
          indices.map((i) => recipe.shots[i]),
          pool,
          continuous,
        );
    if (!prepared.length) return;
    if (previous) setDirections(previous.directions);
    setRestored(!!previous);
    setSuggested(!previous);
    setPhotos(prepared);
    request.current = crypto.randomUUID();
  }, [job, busy, picker, photos.length, pool, directions, shotKey, indices, recipe, continuous]);
  const active = job?.status === 'generating' || job?.status === 'preparing';
  // Older render-only jobs can be reopened for comparison but cannot deliver AI takes.
  const variant = job?.config.timeline?.variants[0];
  const tour = job?.config.timeline?.continuousReel;
  // Keep the existing individual-take controls and billing path for every other order.
  const staff = tester && !locked && (job ? !!tour : continuous && !presenter);
  const currentScene = Math.min(scene, recipe.shots.length - 1);
  const master = completedMaster(job);
  const canResume =
    (tour ? catalog?.creation?.continuousReel : catalog?.creation?.enabled) &&
    variant?.name === 'Reel takes' &&
    variant.clips.length > 0 &&
    variant.clips.every(
      ({ effect }) =>
        effect &&
        ('prompt' in effect ? !!effect.prompt.trim() : ai.some((item) => item.slug === effect.preset)),
    );
  const clips =
    job?.status === 'completed'
      ? job.config.timeline?.variants.flatMap((v) => v.clips).filter((c) => job.videoFiles?.clips?.[c.id]) ||
        []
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
    if (needsPlan && input.some((item) => !item.fileId || !item.shootId))
      throw Error('Choose photos from one listing with a matching floor plan.');
    const items =
      continuous || input.length === indices.length
        ? input
        : all
          ? []
          : [input[index] || input[0]].filter(Boolean);
    if (!items.length || items.length > indices.length || (!continuous && items.length !== indices.length))
      throw Error('Choose one listing photo for each shot.');
    if (targetListing && items.some((item) => item.fileId && item.listingId !== targetListing))
      throw Error('Choose photos from this listing, or change the listing before you start.');
    const media: V4Media[] = [];
    for (const item of items) {
      if (item.fileId) {
        media.push(shootPhoto(item));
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
    const previous =
      !photos.length && !Object.keys(directions).length
        ? restoreShots(shotKey, media, indices, continuous)
        : undefined;
    setRestored(!!previous);
    const matched =
      autoAttach && !photos.length && !previous && media.length > 1 && media.length === indices.length
        ? matchPhotos(
            indices.map((i) => recipe.shots[i]),
            media,
            continuous,
          )
        : undefined;
    const next = previous?.photos ?? matched ?? fillRoute(media);
    setSuggested(!!matched);
    if (previous) setDirections(previous.directions);
    else if (Object.keys(directions).length) rememberShots(shotKey, next, directions);
    setPhotos(next);
    request.current = crypto.randomUUID();
  }
  function fillRoute(media: V4Media[]) {
    if (!continuous || !media.length || media.length === indices.length) return media;
    const route = matchPhotos(indices.map((i) => recipe.shots[i]), media, true);
    return route.length ? route : indices.map((_, i) => media[Math.floor((i * media.length) / indices.length)]);
  }
  function assignPhoto(i: number, photo: V4Media, from?: number) {
    if (!photo) return;
    const next = [...photos];
    const existing = from ?? (continuous ? -1 : photos.findIndex((item) => item.id === photo.id));
    if (existing >= 0) next[existing] = photos[i];
    next[i] = photo;
    setPhotos(next);
    setSuggested(false);
    setRestored(false);
    rememberShots(shotKey, next, directions);
    request.current = crypto.randomUUID();
  }
  function choosePhotos() {
    if (!provided) {
      setPicker(true);
      return;
    }
    const picked = independentPhotos(photos).flatMap(
      (photo) => options.items.find((item) => item.fileId === photo.fileId) || [],
    );
    const initial = targetListing ? selection.filter((item) => item.listingId === targetListing) : selection;
    openMedia({
      ...(needsPlan && { shootsOnly: true }),
      min: continuous ? 1 : indices.length,
      max: indices.length,
      selected: picked.length
        ? picked
        : all
          ? initial.slice(0, indices.length)
          : initial.slice(index, index + 1),
      onApply: (items) => {
        setStep('scenes');
        void run(() => applySelection(items));
      },
    });
  }
  async function review() {
    if (tourUnavailable) throw Error('Continuous tours are temporarily unavailable. Keep this plan and try again later.');
    if (needsPlan && (!continuous || !plan))
      throw Error('Select the floor plan for this shoot before reviewing your order.');
    if (
      photos.length !== indices.length ||
      (!continuous && independentPhotos(photos).length !== photos.length)
    )
      throw Error('Choose a different listing photo for each shot.');
    if (
      continuous &&
      listing?.shootId &&
      photos.some((photo) => photo.fileId && photo.shootId !== listing.shootId)
    )
      throw Error('Choose photos from this listing to keep the tour together.');
    const host = await resolveHost(cast, check());
    if (host !== cast.host) setCast({ ...cast, host });
    const input = continuous
      ? continuousTimeline(recipe, photos, prompts, host, plan, propertyCheck)
      : takeTimeline(
          indices.map((i, j) => ({
            mediaId: photos[j].id,
            motion: prompts[i],
            preset: host ? undefined : selected[i],
            presenter: host,
          })),
        );
    const media = independentPhotos(photos);
    const timeline = await video.validateTimeline(
      input,
      media.map((p) => p.id),
    );
    check();
    const validated = timeline.variants[0]?.clips;
    if (
      !validated ||
      (continuous ? !sameContinuousOrder(input, timeline) : !!timeline.continuousReel) ||
      timeline.variants.length !== 1 ||
      validated.length !== indices.length ||
      new Set(validated.map((clip) => clip.id)).size !== indices.length ||
      validated.some((clip, j) => {
        if (
          clip.mediaId !== photos[j].id ||
          !clip.id ||
          clip.duration !== input.variants[0].clips[j].duration ||
          !clip.effect
        )
          return true;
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
      ...initialConfig(preset, media),
      ratio: '9:16' as const,
      duration: continuous ? 30 : indices.length * 5,
      timeline,
    };
    const draft = await work.create(
      {
        name: ((continuous ? 'Tour · ' : 'Takes · ') + recipe.name).slice(0, 100),
        presetId: preset.id,
        media,
        config,
      },
      request.current,
    );
    check();
    if (!confirmedOrder(draft, timeline) || (continuous && draft.version == null)) {
      request.current = crypto.randomUUID();
      throw Error('The saved order changed. Review your scenes again before checkout.');
    }
    forgetShots(shotKey);
    setRestored(false);
    delivery.reviewed(draft, timeline, indices[0]);
    setJob(draft);
    setJobs((items) => [
      { ...draft, mediaCount: media.length },
      ...items.filter((item) => item.id !== draft.id),
    ]);
    request.current = crypto.randomUUID();
    if (!locked && draft.status === 'draft') {
      const total = await video.price(draft.id);
      check();
      setQuote(total);
    }
  }
  async function pay(id: string) {
    if (locked) return;
    const link = await video.checkout(id);
    check();
    if (link) setPayment(link);
    else setJob(await work.get(id));
  }
  async function submit(funding?: VideoFunding) {
    if (locked) return;
    if (tour && (job.version == null || !catalog?.creation?.continuousReel))
      throw Error('Refresh this order to confirm availability and pricing before generating.');
    const confirmed = quote;
    delivery.submit();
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
    try {
      if (check().aborted) return;
    } catch (e) {
      fail(describeError(e));
      return;
    }
    delivery.clear();
    if (master) onClips(0, [master.source], master);
    else if (!tour) onClips(start, takeSources(job, ids));
  }
  if (picker)
    return (
      <MediaPicker
        open
        selected={photos.length ? independentPhotos(photos) : empty}
        preset={preset}
        onClose={() => setPicker(false)}
        onSelect={(items) => {
          if (
            !items.length ||
            items.length > indices.length ||
            (!continuous && items.length !== indices.length) ||
            items.some((m) => m.kind === 'video')
          ) {
            fail('Select exactly ' + indices.length + ' photo' + (all ? 's' : '') + ' in shot order.');
            return;
          }
          request.current = crypto.randomUUID();
          fail('');
          setPhotos(fillRoute(items));
          setSuggested(false);
          setStep('scenes');
        }}
      />
    );
  const missingDirection = indices.find(
    (i) => (continuous || cast.host || !selected[i]) && !prompts[i]?.trim(),
  );
  const portraitIssue = cast.host?.mode === 'portrait' && (!cast.file || !cast.host.consent);
  const missingPhotos = photos.length !== indices.length;
  const reviewDisabled =
    busy ||
    checkingPortrait ||
    (needsPlan && !plan) ||
    portraitIssue ||
    missingPhotos ||
    missingDirection !== undefined;

  function reviewHint() {
    if (busy) return 'Checking the saved scene order…';
    if (checkingPortrait) return 'Checking your portrait…';
    if (portraitIssue)
      return cast.file
        ? 'Confirm portrait consent in Presenter.'
        : 'Add a photo in Presenter or choose a different host.';
    if (missingPhotos) return 'Choose 1–' + indices.length + ' photos from one home to fill the timeline.';
    if (needsPlan && !plan) {
      if (!floorplans.shootId) return 'Choose listing photos with a matching floor plan.';
      if (!floorplans.current) return 'Checking available floor plans…';
      if (floorplans.current.error) return 'Check the floor plans again before review.';
      if (!floorplans.current.plans.length) return 'Choose a listing with a released floor plan.';
      return 'Select the matching floor plan above.';
    }
    if (missingDirection !== undefined)
      return 'Add a camera direction for scene ' + (missingDirection + 1) + '.';
    return 'Review saves a draft. Generation needs your approval.';
  }

  const presenterControls = (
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
  );
  const savedProjects = jobs.map((j) => (
    <button disabled={busy} key={j.id} onClick={() => void run(() => open(j.id))}>
      <Camera />
      {j.name} · {j.status}
    </button>
  ));
  const reviewAction = (
    <button className="rs-primary" disabled={reviewDisabled} onClick={() => void run(review)}>
      <Sparkles /> {locked ? 'Save shot plan' : 'Review video order'}
    </button>
  );
  return (
    <ReelDialog
      close={close}
      locked={busy}
      title={
        job
          ? 'Studio takes'
          : staff
            ? 'Remix Reel'
            : presenter
              ? step === 'choose'
                ? 'Choose presenter'
                : cast.host?.mode === 'portrait'
                  ? 'Your portrait'
                  : 'Customize presenter'
              : mobile || locked
                ? 'Choose scenes'
                : continuous
                  ? 'Plan your continuous tour'
                  : 'Generate video takes'
      }
    >
      {staff && <StaffJourney job={job} ready={!!master} />}
      {(!job || job.status === 'draft' || job.generation?.phase === 'payment') && (
        <VideoBetaNotice source="reels" />
      )}
      {!job ? (
        <>
          {staff ? (
            <div className="rs-staff-heading">
              <div>
                <strong>{recipe.name}</strong>
                {listing?.address &&
                  (!photos.length || photos.every((p) => p.shootId === listing.shootId)) && (
                    <span>{listing.address}</span>
                  )}
              </div>
              <small>
                Continuous tour · 30s · 9:16
                <br />
                {indices.length} scenes · Natural sound
              </small>
            </div>
          ) : (
            !presenter && (
              <p>
                {recipe.name} ·{' '}
                {locked
                  ? 'Choose photos and camera moves to save as a draft.'
                  : autoAttach
                    ? 'Check each photo and camera move before reviewing the total.'
                    : 'Choose a property photo for each shot in order. You can also reopen an earlier take below.'}
              </p>
            )
          )}
          {catalog === undefined ? (
            <p>Checking video tools…</p>
          ) : !enabled ? (
            !locked && (
              <>
                <p className="rs-notice">
                  {tourUnavailable
                    ? 'Continuous tours are temporarily unavailable. You can keep editing and save this plan.'
                    : 'AI video creation is unavailable right now. You can still upload a video in Replace.'}
                </p>
                {tourUnavailable && !needsPlan && !autoAttach && catalog?.creation?.enabled && (
                  <button type="button" disabled={busy} onClick={() => {
                    setSeparate(true);
                    setAll(false);
                    setPhotos([]);
                    request.current = crypto.randomUUID();
                  }}>
                    Switch to separately priced clips
                  </button>
                )}
              </>
            )
          ) : (
            <>
              {!mobile || presenter ? (
                staff ? (
                  <details
                    className="rs-staff-cast"
                    ref={presenterPanel}
                    open={castOpen}
                    onToggle={(event) => setCastOpen(event.currentTarget.open)}
                  >
                    <summary>
                      Presenter ·{' '}
                      {cast.host?.mode === 'character'
                        ? card?.tag || 'Character'
                        : cast.host?.mode === 'portrait'
                          ? 'My portrait'
                          : cast.host
                            ? cast.host.mode + ' host'
                            : 'None'}
                    </summary>
                    {presenterControls}
                  </details>
                ) : (
                  presenterControls
                )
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
                  <div className={staff ? 'rs-row rs-staff-mode' : 'rs-row'}>
                    <button
                      hidden={staff && (needsPlan || !catalog?.creation?.enabled)}
                      disabled={busy || needsPlan || !catalog?.creation?.enabled}
                      aria-pressed={!all}
                      onClick={() => {
                        if (!all) return;
                        setAll(false);
                        setPhotos([]);
                        request.current = crypto.randomUUID();
                      }}
                    >
                      Shot {index + 1}
                    </button>
                    <button
                      hidden={staff && (needsPlan || !catalog?.creation?.enabled)}
                      disabled={busy}
                      aria-pressed={all}
                      onClick={() => {
                        if (all) return;
                        setAll(true);
                        setPhotos([]);
                        request.current = crypto.randomUUID();
                      }}
                    >
                      {supported ? 'One 30s tour' : 'All ' + recipe.shots.length + ' shots'}
                    </button>
                    {usableSelection &&
                      selection.length > 0 &&
                      (!all ||
                        selection.length === indices.length ||
                        (continuous && selection.length < indices.length)) && (
                        <button disabled={busy} onClick={() => void run(applySelection)}>
                          Use selected media
                        </button>
                      )}
                    <button
                      disabled={busy}
                      className={staff && photos.length ? undefined : 'rs-primary'}
                      onClick={choosePhotos}
                    >
                      <ImagePlus /> {photos.length ? 'Change' : 'Choose'} photos
                    </button>
                  </div>
                  {staff && (
                    <details className="rs-staff-guide">
                      <summary>
                        {suggested && photos.length > 0 && (
                          <span>
                            {photos.filter((p, j) => matchesRoom(recipe.shots[indices[j]], p)).length} of{' '}
                            {photos.length} matched by name ·{' '}
                          </span>
                        )}
                        Check the route
                      </summary>
                      <p>Check doorways, room order and lighting. Repeat a view for close-ups.</p>
                      {(propertyCheck || card.propertyCheck) && <p>{propertyCheck || card.propertyCheck}</p>}
                      {handFinishedMap(recipe.id) && <p>{mapNotice}</p>}
                    </details>
                  )}
                  {continuous && !staff && (
                    <section className="rs-take-note">
                      <strong>Continuous tour · 30s · 9:16</strong>
                      <p>
                        Follow a connected path through one property. Check the doors, room order and lighting
                        in each photo. Repeat a view for close-ups.
                      </p>
                      {(propertyCheck || card.propertyCheck) && <p>{propertyCheck || card.propertyCheck}</p>}
                      {handFinishedMap(recipe.id) && <p>{mapNotice}</p>}
                    </section>
                  )}
                  {needsPlan && (
                    <ReelFloorplanPicker
                      state={floorplans}
                      disabled={busy}
                      onChange={() => {
                        request.current = crypto.randomUUID();
                        fail('');
                      }}
                    />
                  )}
                  {restored && photos.length > 0 && (
                    <p role="status">
                      Recovered scene edits for these photos. Review the presenter and directions.
                    </p>
                  )}
                  {autoAttach && !photos.length && (!staff || options.loading || restoring) && (
                    <p role="status">
                      {options.loading || restoring
                        ? 'Looking for listing photos…'
                        : continuous
                          ? 'Choose up to ' + indices.length + ' photos in walking order.'
                          : 'Choose ' +
                            indices.length +
                            (all ? ' different listing photos.' : ' listing photo.')}
                    </p>
                  )}
                  {!staff && suggested && photos.length > 0 && (
                    <p role="status" className="rs-take-note">
                      {listing?.address && photos.every((p) => p.shootId === listing.shootId)
                        ? listing.address + ' · '
                        : ''}
                      {photos.filter((p, j) => matchesRoom(recipe.shots[indices[j]], p)).length} of{' '}
                      {photos.length} matched by name. Check the order and swap photos as needed.
                    </p>
                  )}
                  {staff && (
                    <StaffSceneStrip
                      recipe={recipe}
                      photos={photos}
                      prompts={prompts}
                      scene={currentScene}
                      disabled={busy}
                      select={setScene}
                      choosePhotos={choosePhotos}
                    />
                  )}
                  <div className={staff ? 'rs-staff-scenes' : 'rs-stack'}>
                    {indices.map((i, j) => {
                      const fx = ai.find((e) => e.slug === selected[i]);
                      return (
                        <div
                          key={i}
                          className="rs-box"
                          hidden={staff && (i !== currentScene || !photos.length)}
                        >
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
                              {staff ? (
                                <>
                                  {recipe.shots[i].line || 'Untitled scene'}
                                  {recipe.shots[i].room && <small>{recipe.shots[i].room}</small>}
                                </>
                              ) : (
                                <>
                                  {i + 1} · {recipe.shots[i].line || 'Untitled shot'}
                                  {recipe.shots[i].room ? ' · ' + recipe.shots[i].room : ''}
                                  {continuous && ' · ' + recipe.shots[i].sec + 's'}
                                </>
                              )}
                            </b>
                            {photos.length > 1 && (
                              <span className="rs-take-order">
                                <button
                                  aria-label={'Move photo ' + (j + 1) + ' earlier'}
                                  disabled={busy || !j}
                                  onClick={() => assignPhoto(j, photos[j - 1], j - 1)}
                                >
                                  <ArrowUp size={15} />
                                </button>
                                <button
                                  aria-label={'Move photo ' + (j + 1) + ' later'}
                                  disabled={busy || j === photos.length - 1}
                                  onClick={() => assignPhoto(j, photos[j + 1], j + 1)}
                                >
                                  <ArrowDown size={15} />
                                </button>
                              </span>
                            )}
                          </div>
                          {photos[j] && choices.some((p) => p.id === photos[j].id) && choices.length > 1 && (
                            <select
                              aria-label={'Photo for shot ' + (i + 1)}
                              disabled={busy}
                              value={photos[j].id}
                              onChange={(e) =>
                                assignPhoto(
                                  j,
                                  choices.find((p) => p.id === e.target.value),
                                )
                              }
                            >
                              {choices.map((photo) => {
                                const slot = photos.findIndex((p) => p.id === photo.id);
                                return (
                                  <option key={photo.id} value={photo.id}>
                                    {photo.name}
                                    {slot >= 0 && slot !== j
                                      ? (continuous ? ' · Also in scene ' : ' · Swap with shot ') + (slot + 1)
                                      : ''}
                                  </option>
                                );
                              })}
                            </select>
                          )}
                          {!cast.host && !continuous && (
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
                          {fx && !cast.host && !continuous ? (
                            <p>
                              {fx.sourceHint || fx.description}{' '}
                              {fx.illustrative ? 'Label as a visualization.' : ''}
                            </p>
                          ) : (
                            <>
                              {staff && <span className="rs-staff-direction">Camera direction</span>}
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
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {!staff && !locked && (
                    <p>
                      {continuous
                        ? 'Muse 2 will create one continuous video with natural sound. You can trim each scene and edit its caption in the timeline.'
                        : 'Each take is 5 seconds and generated separately.'}{' '}
                      Review the total before starting.
                    </p>
                  )}
                  {!staff && reviewAction}
                </>
              )}
            </>
          )}
          {!presenter &&
            jobs.length > 0 &&
            (staff ? (
              <details className="rs-staff-library">
                <summary>Saved video projects ({jobs.length})</summary>
                {savedProjects}
              </details>
            ) : (
              <>
                <h3>Saved video projects</h3>
                {savedProjects}
              </>
            ))}
          {staff && (
            <div className="rs-staff-action">
              {error ? (
                <p role="alert">{error}</p>
              ) : (
                <p role="status">
                  {reviewHint()}
                  {!busy && portraitIssue && (
                    <button
                      onClick={() => {
                        if (mobile) setStep('style');
                        else {
                          setCastOpen(true);
                          presenterPanel.current?.scrollIntoView?.({ block: 'start' });
                        }
                      }}
                    >
                      Presenter
                    </button>
                  )}
                  {!busy &&
                    !missingPhotos &&
                    !portraitIssue &&
                    missingDirection !== undefined &&
                    currentScene !== missingDirection && (
                      <button onClick={() => setScene(missingDirection)}>
                        Go to scene {missingDirection + 1}
                      </button>
                    )}
                </p>
              )}
              {reviewAction}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="rs-row">
            <button
              disabled={busy}
              onClick={() => {
                delivery.clear();
                setJobs((items) =>
                  items.map((item) =>
                    item.id === job.id ? { ...item, status: job.status, progress: job.progress } : item,
                  ),
                );
                setJob(undefined);
                setQuote(undefined);
                setPayment(undefined);
                fail('');
              }}
            >
              <ChevronLeft /> {delivery.eligible && job.status === 'draft' ? 'Edit scenes' : 'Library'}
            </button>
            <b>{job.name}</b>
          </div>
          {(!staff || job.status !== 'draft') && (
            <p>
              {job.status} {active && ' · ' + (job.progress || 0) + '%'} · {job.media.length} photos
            </p>
          )}
          {staff && active && (
            <progress
              className="rs-staff-progress"
              aria-label="Reel generation"
              max={100}
              value={job.progress || undefined}
            />
          )}
          {job.status === 'draft' && canResume && (
            <>
              {tour && (
                <section className="rs-take-note">
                  <strong>One continuous 30s tour · 720p · 9:16</strong>
                  {tour.floorplanMediaId && (
                    <p>
                      Floor plan ·{' '}
                      {plan && tour.floorplanMediaId === 'file:' + plan.fileId
                        ? plan.name
                        : tour.floorplanMediaId}
                    </p>
                  )}
                  {handFinishedMap(tour.templateId) && <p>{mapNotice}</p>}
                  {tour.direction && <p>{tour.direction}</p>}
                  <p>
                    {tour.beats.length} editable scenes · {job.media.length} photos · Ambient sound
                  </p>
                </section>
              )}
              <OrderPresenter clips={variant.clips} cast={cast} />
              <TakeReview job={job} />
              {!locked && delivery.eligible && (
                <p className={staff ? 'rs-staff-auto' : 'rs-take-note'}>
                  {staff
                    ? 'Keep this window open to add the tour automatically.'
                    : 'After approval, keep this window open to add ' +
                      (tour ? 'the full tour' : 'the finished takes') +
                      ' to your timeline.'}
                  {indices.some((i) => recipe.shots[i]?.source) &&
                    ' This replaces the footage in the selected shots. You can undo the change in the editor.'}
                </p>
              )}
            </>
          )}
          {job.status === 'draft' && !quote && !canResume && (
            <p>To create new takes, go back and choose the photos and camera movement for this reel.</p>
          )}
          {job.status === 'draft' && !locked && !quote && canResume && (
            <button disabled={busy} onClick={() => void run(async () => setQuote(await video.price(job.id)))}>
              Check total
            </button>
          )}
          {!locked &&
            quote &&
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
            ) : staff ? (
              <div className="rs-staff-action">
                <p>Uses provider resources. No client credits or card will be charged.</p>
                <button className="rs-primary" disabled={busy} onClick={() => void run(() => submit())}>
                  Approve and generate tour
                </button>
              </div>
            ) : (
              <button className="rs-primary" disabled={busy} onClick={() => void run(() => submit())}>
                {tour ? 'Approve and generate tour' : 'Generate takes'}
              </button>
            ))}
          {active && (
            <>
              <p role="status">
                {delivery.eligible && job.generation?.phase !== 'payment'
                  ? tour
                    ? 'Keep this window open to add all scenes to your timeline. You can also reopen the tour in Studio takes.'
                    : 'Keep this window open to add your takes automatically. If you leave, reopen this order in Studio takes.'
                  : 'Reopen this project in Studio takes to check progress later.'}
              </p>
              {!locked &&
                job.generation?.phase === 'payment' &&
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
                  onClick={() =>
                    void run(async () => {
                      delivery.clear();
                      setJob(await work.run(job.id, 'cancel'));
                    })
                  }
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
            (tour ? (
              master ? (
                <>
                  <video
                    className="rs-tour-playback"
                    controls
                    playsInline
                    preload="metadata"
                    src={job.videoFiles.clips[master.source.id]}
                  />
                  <p>
                    Check the room sequence, continuity and property details before sharing. This replaces the
                    current timeline. You can undo the change.
                  </p>
                  <button className="rs-primary" onClick={() => take([master.source.id], 0)}>
                    <Check /> Use all {tour.beats.length} scenes
                  </button>
                </>
              ) : (
                <p role="alert">
                  The saved tour is missing its film or scene timings. Reopen the order to check again.
                </p>
              )
            ) : !clips.length ? (
              <p>This project has no individual generated takes.</p>
            ) : (
              <>
                <p>
                  Check walls, proportions and listing details against the original. Disclose virtual staging
                  before sharing.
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
      {busy && (!staff || job) && (
        <p role="status">
          <LoaderCircle className="animate-spin" /> Checking order…
        </p>
      )}
      {error && (!staff || job) && <p role="alert">{error}</p>}
    </ReelDialog>
  );
}
