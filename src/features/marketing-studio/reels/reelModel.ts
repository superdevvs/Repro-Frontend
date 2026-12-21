import type { StudioPlan } from '../studioProject';
import type { VideoTimeline } from '@/features/studio-video/types';
import { newId } from '@/features/studio-video/timeline';
import { recipes, samples } from './recipes';

export const effects = ['cut', 'fade', 'flash', 'wipe', 'push', 'snap', 'split'] as const;
export const scores = ['cinema', 'lofi', 'pulse', 'foley', 'off'] as const;
export type Source = { name: string; duration: number } & (
  | { kind: 'social'; id: string }
  | { kind: 'generated'; id: string; workspace: string }
);
export type Shot = {
  clip: number;
  sec: number;
  fx: (typeof effects)[number];
  line: string;
  source?: Source;
  motion?: string;
  trim?: number;
  speed?: number;
  audio?: string;
  clipVolume?: number;
  cutSound?: boolean;
};
export type Recipe = {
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
export const sourceKey = (s: Shot) =>
  !s.source
    ? 'sample:' + s.clip
    : s.source.kind === 'social'
      ? 'asset:' + s.source.id
      : 'studio:' + s.source.workspace + ':' + s.source.id;
export const samplePath = (id: number, type = 'jpg') => '/studio-video/effects/' + samples[id] + '.' + type;
export const label = (text: string) => text.replaceAll('-', ' ').replace(/^./, (c) => c.toUpperCase());
export const shotName = (s: Shot) => s.source?.name || label(samples[s.clip]);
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
    Number.isInteger(r.id) &&
    !!recipes[r.id] &&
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
    r.shots.length <= maxShots &&
    r.shots.every(
      (s) =>
        s &&
        Number.isInteger(s.clip) &&
        !!samples[s.clip] &&
        text(s.line, 100) &&
        valid(s.sec, 1, 15) &&
        effects.includes(s.fx) &&
        (s.source === undefined || validSource(s.source)) &&
        (s.motion === undefined || text(s.motion, 300)) &&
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
    filter: 'Saved',
    sound: r.sound,
    accent: r.accent,
    bpm: r.bpm,
    showText: r.showText,
    volume: r.volume,
    font: r.font,
    placement: r.placement,
    brief: 'Replace the samples with your own footage and edit the captions for this listing.',
    shots: r.shots.map(({ clip, sec, fx, cutSound }, i) => ({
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
  const shots: Shot[] = plan.shots.slice(0, maxShots).map((s, i) => {
    const slot = assets[s.assetIndex] || base.shots[i % base.shots.length];
    return {
      clip: slot.clip,
      source: slot.source,
      line: (s.caption || s.title).slice(0, 100),
      motion: s.motion?.slice(0, 300),
      audio: s.audio?.slice(0, 300),
      sec: clamp(Number(s.duration) || 3, 1.5, 5),
      fx: s.transition === 'dissolve' ? 'fade' : s.transition === 'wipe' ? 'wipe' : 'cut',
    };
  });
  return {
    ...base,
    name: plan.title.slice(0, 120),
    brief: plan.summary.slice(0, 2000),
    category: 'Robbie remix',
    accent: /^#[a-f\d]{6}$/i.test(plan.accent) ? plan.accent : base.accent,
    shots,
  };
}

// Generate the actual raw takes. The editable overlay and mix are rendered exactly once, in the reel editor.
// A full five-second take keeps the entire motion available to trim, even for a one-second beat.
export function takeTimeline(choices: { mediaId: string; motion: string; preset?: string }[]): VideoTimeline {
  if (!choices.length || choices.length > maxShots) throw Error('Choose a photo for each take.');
  return {
    version: 2,
    format: 'portrait',
    framing: 'fill',
    resolution: '1080p',
    branding: 'unbranded',
    variants: [
      {
        name: 'Reel takes',
        clips: choices.map(({ mediaId, motion, preset }) => ({
          id: newId('take'),
          mediaId,
          duration: 5,
          effect: preset ? { preset } : { prompt: motion.trim().slice(0, 300) },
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
  const end = Math.max(0.01, duration - Math.min(0.043, duration * 0.05));
  const trim = clamp(shot.trim || 0, 0, Math.max(0, end - 0.15));
  const span = Math.min(end - trim, shot.sec * (shot.speed || (shot.source ? 1 : 8)));
  const rate = span / shot.sec;
  // Preserve unmodified speech tempo when a client enables the source track.
  const ramp =
    rate >= 6 || shot.clipVolume
      ? 0
      : ['flash', 'snap'].includes(shot.fx)
        ? 0.3
        : shot.fx === 'push'
          ? 0.24
          : 0.15;
  return { trim, span, rate, ramp };
}
