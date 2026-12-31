import { isBeat, validBeat, type BeatSelection } from './beatMusic';
import type { StudioPlan } from '../studioProject';
import { verticalById } from './verticals';
import type { VideoHost, VideoTimeline } from '@/features/studio-video/types';
import { newId } from '@/features/studio-video/timeline';
import { recipes, samples } from './recipes';
import {validMap, type ReelMap} from './reelMap';

export const effects = ['cut', 'fade', 'flash', 'wipe', 'push', 'snap', 'split'] as const;
export const scores = ['cinema', 'lofi', 'pulse', 'foley', 'off'] as const;
export type Source = { name: string; duration: number } & (
  | { kind: 'social'; id: string }
  | { kind: 'generated'; id: string; workspace: string }
);
export type BeatFocus = {
  /** Present only on the original Brett Manor sample mask. */
  brettBreak?: true;
  x: number; y: number; w: number; h: number; label: string;
  /** Optional source-specific silhouette, normalized x/y pairs. */
  outline?: number[];
};
export type Shot = {
  clip: number;
  photo?: boolean;
  focus?: BeatFocus;
  demoStill?: number;
  sec: number;
  fx: (typeof effects)[number];
  line: string;
  autoLine?: string;
  source?: Source;
  motion?: string;
  room?: string;
  trim?: number;
  speed?: number;
  audio?: string;
  clipVolume?: number;
  cutSound?: boolean;
  zoom?: number;
  focalX?: number;
  focalY?: number;
};
export type Recipe = {
  /** Stable catalog selection, never a private playback URL. */
  film?: string;
  loop?: boolean;
  beat?: BeatSelection;
  floorplan?: ReelMap;
  id: number;
  name: string;
  category: string;
  filter: string;
  sound: (typeof scores)[number];
  bpm: number;
  accent: string;
  brief: string;
  shots: Shot[];
  font?: 'bold' | 'serif' | 'clean';
  placement?: 'top' | 'center' | 'lower';
  showText?: boolean;
  volume?: number;
};
export const maxShots = 12;
export const shotLimit = (r: Recipe) => isBeat(r) ? 19 : maxShots;
export const minimumShot = (r: Recipe) => isBeat(r) ? 0.5 : 1;
export const isPhoto = (s: Shot) => !!s.photo || (!s.source && !!s.demoStill);
export const demoPhoto = (n: number) => '/studio-video/beat/' + n + '.jpg?v=hd3';
export const sourceKey = (s: Shot) =>
  !s.source
    ? s.demoStill ? 'demo-photo:' + s.demoStill : 'sample:' + s.clip
    : s.source.kind === 'social'
      ? 'asset:' + s.source.id
      : 'studio:' + s.source.workspace + ':' + s.source.id;
export const samplePath = (id: number, type = 'jpg') => '/studio-video/effects/' + samples[id] + '.' + type;
export const label = (text: string) => text.replaceAll('-', ' ').replace(/^./, (c) => c.toUpperCase());
export const shotName = (s: Shot) => s.source?.name || (s.demoStill ? s.room || 'Photo ' + s.demoStill : label(samples[s.clip]));
export const duration = (recipe: Recipe) => startAt(recipe, recipe.shots.length);
export const startAt = (recipe: Recipe, i: number) =>
  Math.round(recipe.shots.slice(0, i).reduce((t, s) => t + s.sec, 0) * 1000) / 1000;
export const indexAt = (recipe: Recipe, t: number) => {
  const i = recipe.shots.findIndex((_, index) => startAt(recipe, index + 1) > t);
  return i < 0 ? recipe.shots.length - 1 : i;
};
export const stamp = (t: number) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const valid = (v: unknown, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const text = (v: unknown, max: number) => typeof v === 'string' && v.length <= max;
const validSource = (v: Source) =>
  v &&
  text(v.name, 300) &&
  text(v.id, 128) &&
  valid(v.duration, 0.1, 86400) &&
  (v.kind === 'social' || (v.kind === 'generated' && text(v.workspace, 128)));
export function validRecipe(value: unknown): value is Recipe {
  const r = value as Recipe;
  return (
    !!r &&
    (r.film === undefined || (typeof r.film === 'string' && /^[a-f0-9]{64}$/.test(r.film))) &&
    (r.loop === undefined || typeof r.loop === 'boolean') &&
    Number.isInteger(r.id) &&
    (r.beat === undefined || (isBeat(r) && validBeat(r.beat))) &&
    (!!recipes[r.id] || verticalById.has(r.id)) &&
    text(r.name, 120) &&
    text(r.category, 64) &&
    text(r.brief, 2000) &&
    text(r.filter, 64) &&
    /^#[a-f\d]{6}$/i.test(r.accent) &&
    scores.includes(r.sound) &&
    valid(r.bpm, 40, 210) &&
    (r.volume === undefined || valid(r.volume, 0, 1)) &&
    Array.isArray(r.shots) &&
    r.shots.length > 0 &&
    r.shots.length <= shotLimit(r) &&
    validMap(r) &&
    r.shots.every(
      (s) =>
        s &&
        Number.isInteger(s.clip) &&
        (s.photo === undefined || (s.photo === true && isBeat(r) && s.source?.kind === 'social' && !s.clipVolume)) &&
        !!samples[s.clip] &&
        (s.demoStill === undefined || (isBeat(r) && Number.isInteger(s.demoStill) && valid(s.demoStill, 1, 19))) &&
        text(s.line, 100) && (s.autoLine === undefined || text(s.autoLine, 100)) &&
        valid(s.sec, minimumShot(r), 15) &&
        (s.focus === undefined || (isBeat(r) && s.focus && text(s.focus.label, 48) &&
          (s.focus.brettBreak === undefined || (s.focus.brettBreak === true && s.demoStill === 9)) &&
          valid(s.focus.x, 0, 1) && valid(s.focus.y, 0, 1) &&
          valid(s.focus.w, 0.01, 1) && valid(s.focus.h, 0.01, 1) &&
          (s.focus.outline === undefined || (Array.isArray(s.focus.outline) &&
            s.focus.outline.length >= 6 && s.focus.outline.length <= 512 &&
            s.focus.outline.length % 2 === 0 && s.focus.outline.every(n => valid(n, 0, 1)))))) &&
        effects.includes(s.fx) &&
        (s.source === undefined || validSource(s.source)) &&
        (s.motion === undefined || text(s.motion, 300)) &&
        (s.room === undefined || text(s.room, 60)) &&
        valid(s.zoom ?? 1, 1, 2.5) &&
        valid(s.focalX ?? 0.5, 0, 1) &&
        valid(s.focalY ?? 0.5, 0, 1) &&
        valid(s.clipVolume ?? 0, 0, 1) &&
        (s.audio === undefined || text(s.audio, 300)) &&
        valid(s.trim ?? 0, 0, s.source?.duration ?? 5) &&
        valid(s.speed ?? 1, 0.25, 4),
    )
  );
}

// A personal template is only a layout. Strip client text, prompts and all private source references.
export function asTemplate(r: Recipe, name: string): Recipe {
  return {
    id: r.id,
    name: name.trim().slice(0, 60),
    category: 'My template',
    ...(isBeat(r) && r.beat ? { beat: r.beat } : {}),
    filter: 'Saved',
    sound: r.sound,
    accent: r.accent,
    bpm: r.bpm,
    showText: r.showText,
    volume: r.volume,
    font: r.font,
    placement: r.placement,
    brief: 'Replace the samples with your own footage and edit the captions for this listing.',
    shots: r.shots.map(({ clip, sec, fx, cutSound, demoStill }, i) => ({
      ...(demoStill ? { demoStill } : {}),
      clip,
      sec,
      fx,
      cutSound,
      line: i === 0 ? 'Add your hook' : i === r.shots.length - 1 ? 'Add an invitation' : 'Add a detail',
    })),
  };
}

export function fromPlan(plan: StudioPlan, assets: Shot[], base: Recipe): Recipe {
  if (!plan.shots?.length) throw Error('Ask Robbie for a sequence of moving shots.');
  const shots: Shot[] = plan.shots.slice(0, shotLimit(base)).map((s) => {
    const slot = assets[s.assetIndex];
    if (!slot) throw Error('A proposed video is missing. Revise the plan or choose another listing.');
    return {
      clip: slot.clip,
      photo: isBeat(base) ? slot.photo : undefined,
      focus: isBeat(base) ? slot.focus : undefined,
      source: slot.source,
      trim: slot.trim,
      speed: slot.speed,
      zoom: slot.zoom,
      focalX: slot.focalX,
      focalY: slot.focalY,
      clipVolume: slot.clipVolume,
      line: (s.caption || s.title).slice(0, 100),
      motion: s.motion?.slice(0, 300),
      audio: s.audio?.slice(0, 300),
      sec: clamp(Number(s.duration) || 3, 1.5, 5),
      fx: s.transition === 'dissolve' ? 'fade' : s.transition === 'wipe' ? 'wipe' : 'cut',
    };
  });
  return {
    ...base,
    loop: undefined,
    floorplan: undefined,
    name: plan.title.slice(0, 120),
    brief: plan.summary.slice(0, 2000),
    category: 'Robbie remix',
    accent: /^#[a-f\d]{6}$/i.test(plan.accent) ? plan.accent : base.accent,
    shots,
  };
}

// Generate the actual raw takes. The editable overlay and mix are rendered exactly once, in the reel editor.
// A full five-second take keeps the entire motion available to trim, even for a one-second beat.
export function takeTimeline(
  choices: { mediaId: string; motion: string; preset?: string; presenter?: VideoHost }[],
): VideoTimeline {
  if (!choices.length || choices.length > maxShots) throw Error('Choose a photo for each take.');
  if (
    choices.some(
      (c) =>
        !c.mediaId?.trim() ||
        (!c.preset && (!c.motion?.trim() || c.motion.trim().length > 300)) ||
        (c.presenter &&
          (c.preset || (c.presenter.mode === 'portrait' && (!c.presenter.assetId || !c.presenter.consent)))),
    )
  )
    throw Error('Check the photo, presenter and motion for each shot.');
  return {
    version: 2,
    format: 'portrait',
    framing: 'fill',
    resolution: '1080p',
    branding: 'unbranded',
    variants: [
      {
        name: 'Reel takes',
        clips: choices.map(({ mediaId, motion, preset, presenter }) => ({
          id: newId('take'),
          mediaId,
          duration: 5,
          effect: preset ? { preset } : { prompt: motion.trim(), ...(presenter ? { presenter } : {}) },
        })),
        text: [],
        audio: null,
        transitions: [],
      },
    ],
  };
}

// Bound both ends even when the source is shorter than the requested playback window.
export function sourceWindow(shot: Shot, duration: number) {
  const master = shot.source?.kind === 'generated' && shot.source.duration === 30 && shot.speed === 1;
  const end = Math.max(0.01, duration - (master ? 0 : Math.min(0.043, duration * 0.05)));
  const trim = clamp(shot.trim || 0, 0, Math.max(0, end - 0.15));
  const span = Math.min(end - trim, shot.sec * (shot.speed || (shot.source ? 1 : 8)));
  const rate = span / shot.sec;
  // Preserve unmodified speech tempo when a client enables the source track.
  const ramp =
    rate >= 6 || shot.clipVolume || shot.speed
      ? 0
      : ['flash', 'snap'].includes(shot.fx)
        ? 0.3
        : shot.fx === 'push'
          ? 0.24
          : 0.15;
  return { trim, span, rate, ramp };
}

// Consecutive captions in a continuous take share a single running decoder. Splits,
// trims, speed changes and editorial transitions can still use individual players.
export function continuesTake(shots: Shot[], index: number) {
  const a = shots[index - 1], b = shots[index];
  return !!a && !!b && a.source?.kind === 'generated' && a.source.duration === 30 &&
    a.speed === 1 && b.speed === 1 && a.fx !== 'split' && b.fx === 'cut' &&
    sourceKey(a) === sourceKey(b) && Math.abs((a.trim ?? 0) + a.sec - (b.trim ?? 0)) < 0.001;
}
// Assign non-overlapping intervals when a walkthrough supplies multiple shots.
// Shorter sources play proportionally slower; never pad an ending with a still frame.
export function fillSamples(recipe: Recipe, sources: Source[], photos: ReadonlySet<string> = new Set()) {
  if (!sources.length) throw Error('Choose at least one video.');
  let next = 0;
  const slots = recipe.shots.filter((s) => !s.source);
  const offsets = sources.map(() => 0);
  const rates = sources.map((source, j) => {
    if (photos.has(source.id) && isBeat(recipe)) return 1;
    const requested = slots.reduce((sum, s, i) => sum + (i % sources.length === j ? s.sec : 0), 0);
    if (!requested) return 1;
    const rate = Math.min(1, (source.duration - 0.05) / requested);
    if (rate < 0.25)
      throw Error(
        'This clip is too short to fill the remaining shots. Add it to one shot or choose longer footage.',
      );
    return rate;
  });
  return {
    ...recipe,
    shots: recipe.shots.map((s) => {
      if (s.source) return s;
      const j = next++ % sources.length;
      if (isBeat(recipe) && photos.has(sources[j].id)) {
        return { ...s, focus: undefined, source: sources[j], photo: true, trim: 0, speed: 1, clipVolume: 0 };
      }
      const trim = offsets[j];
      offsets[j] += rates[j] * s.sec;
      return { ...s, focus: undefined, source: sources[j], trim, speed: rates[j], clipVolume: 0 };
    }),
  };
}

// Split-screen cameras retain their own source window, including two cuts from the same walkthrough.
export function cameras(shots: Shot[], index: number): Shot[] {
  const shot = shots[index];
  if (shot.fx !== 'split') return [shot];
  for (let offset = 1; offset < shots.length; offset++) {
    const other = shots[(index + offset) % shots.length];
    if (sourceKey(other) !== sourceKey(shot) || (other.trim ?? 0) !== (shot.trim ?? 0)) {
      return [
        shot,
        {
          ...other,
          sec: shot.sec,
          speed: clamp(((other.speed ?? (other.source ? 1 : 8)) * other.sec) / shot.sec, 0.125, 8),
        },
      ];
    }
  }
  return [shot];
}

export function hasReelAudio(recipe: Recipe) {
  return (recipe.sound !== 'off' && recipe.volume !== 0) || recipe.shots.some((s) => !!s.clipVolume);
}

export function deliveryBitrate(length: number) {
  // Leave room for AAC audio, MP4 headers and the encoder's variable-rate overshoot.
  return clamp(Math.floor((26_000_000 * 8) / length - 128_000), 600_000, 8_000_000);
}
