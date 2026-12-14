import { DEFAULT_AUDIO } from './editorOps';
import { effectInputsReady, needsEffectSetup } from './effectInputs';
import { matchLoopOpeningCrop } from './stillCamera';
import { clipStarts, effectBlockReason, emptyVariant, newId, snapToBeats, totalDuration } from './timeline';
import type { ClipEffect, EffectPoint, PresetClipEffect, ScenePhoto, TimelineAudio, TimelineClip, TimelineText, TimelineVariant, VideoEffectPreset, VideoTimeline } from './types';
import type { VideoStyle, VideoStyleField, VideoStylePhotoTag, VideoStyleRequirement, VideoStyleShotRole } from './videoStyles';

export interface VideoStylePhoto extends ScenePhoto {
  tags?: readonly VideoStylePhotoTag[];
  level?: string;
  unit?: string;
  capturedAt?: string;
  floorPlan?: { mediaId: string; anchor?: EffectPoint; label?: string };
}

export type VideoStyleSoundtrack = ({ trackId: string } | { uploadId: string }) & {
  bpm?: number | null;
  beats?: readonly number[];
};

export interface VideoStyleOptions {
  fields?: Partial<Record<VideoStyleField, string>>;
  soundtrack?: VideoStyleSoundtrack;
  narration?: { uploadId: string; durationSeconds?: number; captions?: readonly { start: number; content: string }[] };
  heroEffect?: VideoEffectPreset;
  effects?: readonly VideoEffectPreset[];
}

export interface VideoStylePlan {
  timeline: VideoTimeline;
  missingInputs: string[];
}

const STAGE_CAPTIONS = { before: 'Before', 'in-progress': 'In progress', completed: 'Completed' } as const;
const EDITORIAL_TAGS: readonly VideoStylePhotoTag[] = ['floor-plan', 'neighborhood', 'before', 'in-progress', 'completed'];
const ROOM_LABELS: Record<string, string> = {
  front_exterior: 'Exterior', front_approach: 'Exterior', aerial: 'Exterior',
  living: 'Living', family: 'Living', kitchen: 'Kitchen', dining: 'Dining',
  primary: 'Bedroom', bedroom: 'Bedroom', bathroom: 'Bath', office: 'Office',
  backyard: 'Outdoors', yard: 'Outdoors', patio: 'Outdoors', rear_exterior: 'Outdoors',
};
const OUTDOOR_ROOMS = new Set(['patio', 'yard', 'backyard', 'deck', 'pool', 'balcony', 'courtyard']);
const MIN_CLIP_DURATION = 1.5;
const MAX_CLIP_DURATION = 15;
const MAX_TEXT_CHARACTERS = 120;
const roundSeconds = (number: number) => Math.round(number * 1000) / 1000;

const captionDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

function captureDate(photo: VideoStylePhoto): string | undefined {
  const date = photo.capturedAt?.trim() ?? '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  const timestamp = Date.parse(date);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === date ? date : undefined;
}

function stageTag(photo: VideoStylePhoto): keyof typeof STAGE_CAPTIONS | undefined {
  return photo.tags?.find((tag) => tag === 'before' || tag === 'in-progress' || tag === 'completed');
}

function sceneName(photo: VideoStylePhoto): string {
  return (photo.room ?? '').trim().toLowerCase().replaceAll(' ', '_');
}

function matchesShot(photo: VideoStylePhoto, role: VideoStyleShotRole): boolean {
  if (role in STAGE_CAPTIONS) return stageTag(photo) === role;
  if (photo.tags?.includes(role as VideoStylePhotoTag)) return true;
  const scene = sceneName(photo);
  switch (role) {
    case 'front': return (photo.isFront || scene === 'front_exterior' || scene === 'front_approach') && !scene.includes('aerial');
    case 'interior': return photo.scene === 'interior';
    case 'exterior': return photo.scene === 'exterior';
    case 'outdoor': return OUTDOOR_ROOMS.has(scene);
    case 'aerial': return scene === 'aerial' || scene === 'supporting_aerial';
    case 'living': return scene.startsWith('living') || scene.startsWith('family');
    case 'kitchen': return scene.startsWith('kitchen');
    case 'bedroom': return scene.startsWith('bedroom') || scene.startsWith('primary');
    default: return false;
  }
}

/** Preserve the operator's labels and original ordering inside each named group. */
function groupPhotos(photos: readonly VideoStylePhoto[], key: 'level' | 'unit'): VideoStylePhoto[][] {
  const groups = new Map<string, VideoStylePhoto[]>();
  for (const photo of photos) {
    const label = photo[key]?.trim().toLowerCase();
    if (!label) continue;
    const group = groups.get(label) ?? [];
    group.push(photo);
    groups.set(label, group);
  }
  return [...groups.entries()]
    .sort(([left], [right]) => left.localeCompare(right, 'en', { numeric: true }))
    .map(([, group]) => group);
}

function selectPhotos(style: VideoStyle, photos: readonly VideoStylePhoto[], heroPhoto?: VideoStylePhoto): VideoStylePhoto[] {
  const { shots, fill, maxPhotos, groupBy, closingShot } = style.recipe;
  const closer = closingShot ? photos.find((photo) => matchesShot(photo, closingShot)) : undefined;
  const limit = maxPhotos - (closer ? 1 : 0);
  const selected: VideoStylePhoto[] = heroPhoto ? [heroPhoto] : [];
  const used = new Set(selected.map((photo) => photo.mediaId));
  if (closer) used.add(closer.mediaId);
  const available = (filter: (photo: VideoStylePhoto) => boolean) => photos.filter((photo) => !used.has(photo.mediaId) && filter(photo));
  const add = (candidates: readonly VideoStylePhoto[], count = limit) => {
    const next = candidates.slice(0, Math.min(count, limit - selected.length));
    next.forEach((photo) => used.add(photo.mediaId));
    selected.push(...next);
  };
  for (const { role, count } of shots) {
    const candidates = available((photo) => matchesShot(photo, role) && (!groupBy || !photo[groupBy]?.trim()));
    if (style.recipe.captions === 'stage') {
      candidates.sort((left, right) => (captureDate(left) ?? '9999').localeCompare(captureDate(right) ?? '9999'));
    }
    add(candidates, count);
  }
  if (groupBy) {
    const groups = groupPhotos(available(() => true), groupBy).slice(0, limit - selected.length);
    groups.forEach((group, index) => add(group, Math.floor((limit - selected.length) / (groups.length - index))));
  } else if (fill) {
    add(available((photo) => (fill === 'any' || photo.scene === fill) &&
      !photo.tags?.some((tag) => EDITORIAL_TAGS.includes(tag))));
  }
  return closer ? [...selected, closer] : selected;
}

function getBeats(soundtrack?: VideoStyleSoundtrack): number[] {
  const supplied = [...new Set(soundtrack?.beats?.filter((beat) => Number.isFinite(beat) && beat >= 0))];
  if (supplied.length >= 2) return supplied;
  const bpm = soundtrack?.bpm;
  if (!bpm || !Number.isFinite(bpm) || bpm < 30 || bpm > 300) return [];
  const secondsPerBeat = 60 / bpm;
  return Array.from({ length: Math.ceil(120 / secondsPerBeat) }, (_, index) => index * secondsPerBeat);
}

function hasSoundtrack(soundtrack?: VideoStyleSoundtrack): soundtrack is VideoStyleSoundtrack {
  return Boolean(soundtrack && ('trackId' in soundtrack ? soundtrack.trackId.trim() : soundtrack.uploadId.trim()));
}

function meetsRequirement(
  requirement: VideoStyleRequirement,
  photos: readonly VideoStylePhoto[],
  options: VideoStyleOptions,
  beats: readonly number[],
): boolean {
  switch (requirement.kind) {
    case 'field': return Boolean(options.fields?.[requirement.field]?.trim());
    case 'tag': return photos.filter((photo) => matchesShot(photo, requirement.tag)).length >= (requirement.minPhotos ?? 1);
    case 'level':
    case 'unit': return groupPhotos(photos, requirement.kind).length >= requirement.minGroups;
    case 'soundtrack': return hasSoundtrack(options.soundtrack) && beats.length >= 2;
    case 'narration': return Boolean(options.narration?.uploadId.trim());
    case 'capture-date': return photos.length > 0 && photos.every(captureDate);
  }
}

function durationsFor(total: number, count: number, hero: boolean, beats: readonly number[]): number[] {
  if (count === 0) return [];
  const duration = (seconds: number) => roundSeconds(Math.min(MAX_CLIP_DURATION, Math.max(MIN_CLIP_DURATION, seconds)));
  const heroSeconds = Math.min(5, duration(total / count));
  const followingSeconds = duration((total - heroSeconds) / Math.max(1, count - 1));
  const regularSeconds = duration(total / count);
  const lengths = Array.from({ length: count }, (_, index) => hero ? (index === 0 ? heroSeconds : followingSeconds) : regularSeconds);
  if (beats.length < 2) return lengths;
  const snapped = snapToBeats(lengths, [...beats], MIN_CLIP_DURATION);
  return snapped.every((seconds) => seconds <= MAX_CLIP_DURATION) && snapped.reduce((sum, seconds) => sum + seconds, 0) <= 120
    ? snapped : lengths;
}

function sourceAudio(style: VideoStyle, options: VideoStyleOptions, beats: readonly number[]): TimelineAudio | null {
  if (style.slug === 'agent-narrated-tour') {
    const uploadId = options.narration?.uploadId.trim();
    return uploadId ? { ...DEFAULT_AUDIO, uploadId, volume: 1, fadeIn: false, fadeOut: false, beatSync: false, loop: false } : null;
  }
  const soundtrack = options.soundtrack;
  if (style.slug === 'sound-off-story' || !hasSoundtrack(soundtrack)) return null;
  const source = 'trackId' in soundtrack ? { trackId: soundtrack.trackId.trim() } : { uploadId: soundtrack.uploadId.trim() };
  return { ...DEFAULT_AUDIO, ...source, beatSync: style.slug === 'beat-cut-reel' && beats.length >= 2 };
}

function titleContent(title: NonNullable<VideoStyle['recipe']['intro']>, fields: VideoStyleOptions['fields']): string {
  if (title.requires && !fields?.[title.requires]?.trim()) return '';
  const values = title.fields?.map((field) => fields?.[field]?.trim().replace(/\s+/g, ' ')).filter(Boolean) ?? [];
  if (title.style === 'listing-intro' && values.length > 2) {
    return [title.label, values[0], values.slice(1).join(' · ')].filter(Boolean).join('\n');
  }
  return [title.label, ...values].filter(Boolean).join('\n');
}

function captionFor(photo: VideoStylePhoto, style: VideoStyle): string | undefined {
  if (style.recipe.groupBy) return photo[style.recipe.groupBy]?.trim() || undefined;
  if (style.recipe.captions === 'stage') {
    const stage = stageTag(photo);
    const date = captureDate(photo);
    return stage && [STAGE_CAPTIONS[stage], date && captionDate.format(new Date(date))].filter(Boolean).join('\n');
  }
  if (style.recipe.captions === 'rooms') {
    if (photo.tags?.includes('floor-plan')) return 'Floor plan';
    const scene = sceneName(photo);
    return ROOM_LABELS[scene] ?? ROOM_LABELS[scene.split('_')[0]] ?? (photo.scene === 'exterior' ? 'Outdoors' : undefined);
  }
  return undefined;
}

const FLOOR_PLAN_LOCATOR = 'floor-plan-locator';

function floorPlanEffects(
  chosen: readonly VideoStylePhoto[],
  available: readonly VideoStylePhoto[],
  preset: VideoEffectPreset | undefined,
): { effects: Map<string, PresetClipEffect>; invalid: boolean } {
  const plans = new Set(available.filter((photo) => photo.tags?.includes('floor-plan')).map((photo) => photo.mediaId));
  const effects = new Map<string, PresetClipEffect>();
  let invalid = false;
  for (const photo of chosen) {
    const mapping = photo.floorPlan;
    if (!mapping) continue;
    const { mediaId, anchor } = mapping;
    const effect = { preset: FLOOR_PLAN_LOCATOR, referenceMediaIds: [mediaId], anchor };
    const coordinates = anchor && [anchor.x, anchor.y].every((value) => Number.isFinite(value) && value >= 0 && value <= 1);
    if (!preset || mediaId === photo.mediaId || !plans.has(mediaId) || !coordinates || !effectInputsReady(preset, effect)) {
      invalid = true;
      continue;
    }
    effects.set(photo.mediaId, effect);
  }
  return { effects, invalid };
}

function captionSource(photo: VideoStylePhoto, style: VideoStyle, clip: TimelineClip | undefined): string | undefined {
  const effect = clip?.effect;
  if (effect && 'preset' in effect && effect.preset === FLOOR_PLAN_LOCATOR) {
    return photo.floorPlan?.label?.trim() || captionFor(photo, style);
  }
  return captionFor(photo, style);
}

function applyText(style: VideoStyle, variant: TimelineVariant, photos: readonly VideoStylePhoto[], options: VideoStyleOptions): TimelineText[] {
  const starts = clipStarts(variant);
  const end = totalDuration(variant);
  const { intro, outro } = style.recipe;
  const items: TimelineText[] = [];
  const add = (content: string, start: number, duration: number, textStyle: string, position: string) => {
    const normalized = Array.from(content.trim()).slice(0, MAX_TEXT_CHARACTERS).join('');
    if (normalized && duration >= 0.5) {
      items.push({ id: newId('t'), content: normalized, start: roundSeconds(start), duration: roundSeconds(duration), style: textStyle, position });
    }
  };
  if (intro && variant.clips.length) {
    add(titleContent(intro, options.fields), 0, Math.min(4.5, variant.clips[0].duration), intro.style, intro.position);
  }
  if (outro && variant.clips.length) {
    const start = Math.max(starts.at(-1) ?? 0, items[0]?.duration ?? 0);
    add(titleContent(outro, options.fields), start, end - start, outro.style, outro.position);
  }
  photos.forEach((photo, index) => {
    const label = captionSource(photo, style, variant.clips[index]);
    const previous = index > 0 ? captionSource(photos[index - 1], style, variant.clips[index - 1]) : undefined;
    if (!label || (style.recipe.captions !== 'stage' && label.toLowerCase() === previous?.toLowerCase())) return;
    const clip = variant.clips[index];
    const start = index === 0 ? (items.find((item) => item.start === 0)?.duration ?? 0) : starts[index];
    const clipEnd = starts[index] + clip.duration;
    add(label, start, Math.min(2.6, clipEnd - start), 'lower-third', 'lower-left');
  });
  if (style.slug === 'agent-narrated-tour' && options.narration?.uploadId.trim()) {
    const cues = [...new Map((options.narration.captions ?? [])
      .filter((cue) => Number.isFinite(cue.start) && cue.start >= 0 && cue.start <= end - 0.5 && cue.content.trim())
      .map((cue) => [roundSeconds(cue.start), cue.content])).entries()]
      .sort(([left], [right]) => left - right)
      .slice(0, 30 - items.length);
    cues.forEach(([start, content], index) => {
      const next = cues[index + 1]?.[0] ?? end;
      add(content, start, Math.min(end - start, next - start, 5), 'lower-third', 'bottom');
    });
  }
  return items.sort((left, right) => left.start - right.start);
}

function eligibleHero(photos: readonly VideoStylePhoto[], effect?: VideoEffectPreset): VideoStylePhoto | undefined {
  if (!effect) return undefined;
  const suitable = (photo: VideoStylePhoto) => (photo.scene !== 'unknown' || effect.sceneTypes.includes('any')) &&
    !effectBlockReason(effect, photo.scene);
  return photos.find((photo) => photo.tags?.includes('feature') && suitable(photo)) ?? photos.find(suitable);
}

/** Build an ordinary editable timeline using only supplied media and explicit project details. */
export function planVideoStyle(style: VideoStyle, photos: readonly VideoStylePhoto[], options: VideoStyleOptions = {}): VideoStylePlan {
  const unique = [...new Map(photos.filter((photo) => photo.mediaId).map((photo) => [photo.mediaId, photo])).values()];
  const beats = getBeats(options.soundtrack);
  const requestedHero = style.slug === 'motion-hero' ? options.heroEffect : undefined;
  const hero = requestedHero && !needsEffectSetup(requestedHero) ? requestedHero : undefined;
  const heroPhoto = eligibleHero(unique, hero);
  const chosen = selectPhotos(style, unique, heroPhoto);
  const locator = options.effects?.find((effect) => effect.slug === FLOOR_PLAN_LOCATOR);
  const mapping = style.slug === 'floor-plan-tour' ? floorPlanEffects(chosen, unique, locator) : null;
  const missingInputs = (style.requirements ?? [])
    .filter((requirement) => !meetsRequirement(requirement, chosen, options, beats))
    .map((requirement) => requirement.label);
  if (chosen.length < style.minPhotos) missingInputs.unshift('Select at least ' + style.minPhotos + ' photos for this style');
  if (requestedHero && !hero) missingInputs.push('Choose a hero effect that does not require additional setup');
  if (hero && !heroPhoto) missingInputs.push('Select a photo that suits ' + hero.name);
  if (mapping?.invalid) missingInputs.push(locator
    ? 'Choose a tagged floor plan and valid coordinates for every mapped photo'
    : 'Floor-Plan Locator is unavailable for the mapped photos');
  if (style.recipe.captions === 'stage') {
    const dates = chosen.map(captureDate).filter(Boolean);
    if (dates.some((date, index) => index > 0 && date < dates[index - 1])) {
      missingInputs.push('Check that the capture dates follow the construction stages');
    }
  }
  const ordered = style.recipe.finishOnOpening && chosen.length > 1 ? [...chosen, chosen[0]] : chosen;
  const narrationSeconds = style.slug === 'agent-narrated-tour' && options.narration?.uploadId.trim() ? options.narration.durationSeconds : undefined;
  const hasNarrationDuration = Number.isFinite(narrationSeconds) && narrationSeconds! > 0;
  const narrationLimit = Math.min(120, ordered.length * MAX_CLIP_DURATION);
  if (hasNarrationDuration && ordered.length && narrationSeconds! > narrationLimit) {
    missingInputs.push('Choose more photos or shorten the narration to ' + narrationLimit + ' seconds');
  }
  const seconds = hasNarrationDuration ? Math.max(5, Math.min(narrationLimit, narrationSeconds!)) : style.recipe.seconds;
  if (style.slug === 'agent-narrated-tour' && options.narration?.uploadId.trim() && options.narration.captions?.length) {
    const cueLimit = hasNarrationDuration ? Math.min(seconds, narrationSeconds!) : seconds;
    const times = options.narration.captions.map((cue) => cue.start).sort((left, right) => left - right);
    if (times.some((start, index) => !Number.isFinite(start) || start < 0 || start > cueLimit - 0.5 ||
      (index > 0 && start - times[index - 1] < 0.5))) {
      missingInputs.push('Space narration cues at least half a second apart and keep them inside the recording');
    }
  }
  const duration = durationsFor(seconds, ordered.length, Boolean(heroPhoto), style.slug === 'beat-cut-reel' ? beats : []);
  const effect: ClipEffect | null = hero && heroPhoto ? { preset: hero.slug } : null;
  const clips: TimelineClip[] = ordered.map((photo, index) => ({
    id: newId('c'),
    mediaId: photo.mediaId,
    duration: duration[index],
    crop: style.slug === 'seamless-loop' && index === 0 && ordered.length > 1 ? matchLoopOpeningCrop(ordered.length - 1) : null,
    effect: mapping?.effects.get(photo.mediaId) ?? (index === 0 ? effect : null),
    linkedToNext: false,
  }));
  const type = style.recipe.transition;
  const variant: TimelineVariant = {
    ...emptyVariant(style.name),
    ...(style.recipe.look ? { look: style.recipe.look } : {}),
    clips,
    transitions: clips.slice(0, -1).map((clip) => ({ afterClipId: clip.id, type, duration: type === 'cut' ? 0 : 0.6 })),
    audio: sourceAudio(style, options, beats),
  };
  variant.text = applyText(style, variant, ordered, options);
  return {
    timeline: { version: 2, format: style.format, branding: 'unbranded', resolution: '1080p', variants: [variant] },
    missingInputs,
  };
}
