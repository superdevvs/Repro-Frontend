import type { V4Media, V4Workspace } from '@/components/studio/v4/types';
import type { ContinuousReel, VideoHost, VideoTimeline } from '@/features/studio-video/types';
import { duration, startAt, takeTimeline, validRecipe, type Recipe, type Source } from './reelModel';
import { approvedLoop, defaultHost, editorTemplateId, filmCard, orderTemplateId, templateClips, verticalById } from './verticals';
export { hasMapOption as handFinishedMap, mapNotice } from './reelMap';

const planStories = new Set([1105, 1109, 1110, 1111, 1112, 1114, 1115, 1116, 1117, 1130, 1131, 1133, 1135, 1136, 1139, 1140, 1142, 1145, 1147]);
export const needsFloorplan = (id: number) => planStories.has(id);
export type ReelFloorplan = { shootId: number; fileId: number; name: string };

function tourDirection(recipe: Recipe, presenter?: VideoHost, propertyCheck?: string) {
  const original = defaultHost(recipe.id);
  // A remix or replacement presenter has its own action. Never reintroduce the original cast.
  if (recipe.category === 'Robbie remix' || (original && original.mode !== presenter?.mode)) return;
  const originalCard = !recipe.loop && approvedLoop(recipe.id)
    ? templateClips(recipe.id).filter((film) => !film.loop)
      .map((film) => filmCard(recipe.id, film.sha256))
      .find((card) => card?.recipe.shots.length === recipe.shots.length &&
        card.recipe.shots.every((s, i) => s.motion === recipe.shots[i].motion || s.line === recipe.shots[i].line))
    : verticalById.get(recipe.id);
  const guidance = propertyCheck ?? originalCard?.propertyCheck;
  return guidance
    ?.replace(/@Image\d+|<[^>]+>/gi, '')
    .replace(/across views 4, 5 and 6/gi, 'throughout the connected rooms')
    .replace(/\b(?:Label the (?:cutaway|model|visualization)|Disclose staging)[.,]\s*/gi, '')
    .replace(/Disclose the virtual staging in the editor\.\s*| and label this as a miniature/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500);
}

export function canFilmContinuous(recipe: Recipe) {
  const card = verticalById.get(recipe.id);
  return (
    !!card &&
    (!recipe.loop || (!!approvedLoop(recipe.id) && recipe.shots.length === 8 &&
      recipe.shots[0].sec === 4 && recipe.shots.at(-1)?.sec === 5)) &&
    [6, 8].includes(recipe.shots.length) &&
    duration(recipe) === 30 &&
    recipe.shots.every((shot) => shot.sec >= 1.5 && shot.sec <= 15)
  );
}

export function independentPhotos(photos: V4Media[]) {
  return [...new Map(photos.map((photo) => [photo.id, photo])).values()];
}

// Materialize the same visible defaults as PresenterControls and the Studio validator.
// A server-side change to any styling choice after that must invalidate the order.
function styledHost(host?: VideoHost): VideoHost | undefined {
  if (!host) return;
  const human = host.mode === 'male' || host.mode === 'female';
  return {
    ...host,
    wardrobe: host.wardrobe ?? 'As pictured',
    delivery: host.delivery ?? 'Warm',
    framing: host.framing ?? 'Waist up',
    ...(human
      ? { age: host.age ?? 'Adult', hair: host.hair ?? 'Natural', skin: host.skin ?? 'Natural' }
      : {}),
  };
}

export function continuousTimeline(
  recipe: Recipe,
  photos: V4Media[],
  directions: string[],
  presenter?: VideoHost,
  floorplan?: ReelFloorplan,
  propertyCheck?: string,
): VideoTimeline {
  if (!canFilmContinuous(recipe) || photos.length !== recipe.shots.length)
    throw Error('Review the timing and photo for every scene of the 30-second tour.');
  if (new Set(photos.map((photo) => photo.shootId || 'upload')).size !== 1)
    throw Error('Choose photos from one listing or use only your uploads for this tour.');
  if (recipe.loop && photos[0]?.id !== photos.at(-1)?.id)
    throw Error('Use the opening photo again for the loop ending.');
  if (needsFloorplan(recipe.id)) {
    if (
      !floorplan ||
      !floorplan.shootId ||
      !Number.isSafeInteger(floorplan.fileId) ||
      floorplan.fileId <= 0 ||
      photos.some((p) => !p.fileId || p.shootId !== floorplan.shootId || p.fileId === floorplan.fileId)
    )
      throw Error('Choose a matching floor plan and photos from the same shoot.');
  } else if (floorplan) throw Error('This tour does not use a floor plan.');
  const host = styledHost(presenter);
  const direction = tourDirection(recipe, host, propertyCheck);
  const timeline = takeTimeline(
    photos.map((photo, i) => ({
      mediaId: photo.id,
      motion: directions[i],
      presenter: host,
    })),
  );
  const clips = timeline.variants[0].clips;
  const beats = recipe.shots.map((shot, i) => {
    clips[i].duration = shot.sec;
    return { seconds: shot.sec, caption: shot.line.trim() };
  });
  return {
    ...timeline,
    resolution: '720p',
    continuousReel: {
      templateId: orderTemplateId(recipe.id),
      title: recipe.name.trim(),
      beats,
      ...(recipe.loop && { loop: true, ...(recipe.showText === false && { hideCaptions: true }) }),
      ...(direction && { direction }),
      ...(floorplan && { floorplanMediaId: 'file:' + floorplan.fileId }),
    },
  };
}

// Signed playback links are short-lived and must never be part of a saved Reel.
export function orderSignature(timeline: VideoTimeline) {
  const plan = timeline?.continuousReel;
  const variant = timeline?.variants?.[0];
  return JSON.stringify([
    variant?.name,
    timeline?.format,
    timeline?.resolution,
    timeline?.branding,
    plan && [
      timeline.version,
      timeline.framing ?? 'full',
      plan.templateId,
      plan.title,
      plan.direction,
      plan.floorplanMediaId,
      ...(plan.loop || plan.hideCaptions ? [plan.loop, plan.hideCaptions] : []),
      plan.beats.map((b) => [b.seconds, b.caption]),
    ],
    variant?.clips.map(({ id, mediaId, duration, effect }) => [
      id,
      mediaId,
      duration,
      effect && 'prompt' in effect
        ? [effect.prompt, Object.entries(effect.presenter ?? {}).sort(([a], [b]) => a.localeCompare(b))]
        : effect,
    ]),
  ]);
}

function cleanTour(timeline: VideoTimeline) {
  const variant = timeline?.variants?.[0];
  return (
    !!timeline?.continuousReel &&
    timeline.variants?.length === 1 &&
    !variant.transitions?.length &&
    !variant.text?.length &&
    !variant.audio &&
    variant.clips.every((clip) => !clip.crop && !clip.linkedToNext)
  );
}

export function sameContinuousOrder(request: VideoTimeline, received: VideoTimeline) {
  return cleanTour(received) && orderSignature(request) === orderSignature(received);
}

export type Master = { plan: ContinuousReel; directions: string[]; source: Source };
export function completedMaster(job?: V4Workspace): Master | undefined {
  const timeline = job?.config.timeline;
  const variant = timeline?.variants[0];
  const plan = timeline?.continuousReel;
  if (
    !plan ||
    job.status !== 'completed' ||
    !cleanTour(timeline) ||
    variant.name !== 'Reel takes' ||
    ![6, 8].includes(variant.clips.length) ||
    plan.beats.length !== variant.clips.length
  )
    return;
  const id = variant.clips[0].id;
  const directions = variant.clips.map(({ effect }) => (effect && 'prompt' in effect ? effect.prompt : ''));
  if (
    !job.videoFiles?.clips?.[id] ||
    !directions.every((d) => d?.trim()) ||
    plan.beats.some((b, i) => b.seconds !== variant.clips[i].duration)
  )
    return;
  return {
    source: { id, workspace: job.id, kind: 'generated', name: plan.title, duration: 30 },
    plan,
    directions,
  };
}

export function importMaster(recipe: Recipe, { source, plan, directions }: Master): Recipe {
  const editorId = editorTemplateId(plan.templateId);
  const selected = recipe.id === editorId && recipe.shots.length === plan.beats.length &&
    !!recipe.loop === !!plan.loop;
  // Reopen pre-loop orders on their own route, even when launched from today's default.
  const prior = !plan.loop && approvedLoop(editorId)
    ? templateClips(editorId).filter((film) => !film.loop).map((film) => filmCard(editorId, film.sha256)?.recipe)
    : [];
  const base = selected ? recipe : prior.find((item) => item?.shots.every((s, i) =>
    s.motion === directions[i] || s.line === plan.beats[i]?.caption)) ?? prior[0] ?? verticalById.get(editorId)?.recipe;
  if (!base) throw Error('The template for this tour has changed.');
  const result: Recipe = {
    ...base,
    floorplan: undefined,
    name: plan.title,
    loop: plan.loop,
    ...(plan.loop && { showText: !plan.hideCaptions }),
    shots: plan.beats.map((beat, i) => ({
      ...base.shots[Math.min(i, base.shots.length - 1)],
      sec: beat.seconds,
      fx: 'cut',
      source,
      speed: 1,
      zoom: 1,
      focalX: 0.5,
      focalY: 0.5,
      clipVolume: 1,
      cutSound: false,
      line: beat.caption,
      motion: directions[i],
    })),
  };
  result.shots.forEach((scene, i) => {
    scene.trim = startAt(result, i);
  });
  if (!validRecipe(result) || !canFilmContinuous(result))
    throw Error('The saved tour is incomplete. Open its original order to review the scenes.');
  return result;
}
