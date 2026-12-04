import type { ClipEffect, TimelineClip, TimelineVariant, VideoEffectPreset } from './types';

/**
 * Pure timeline edits. Every function returns a new variant and keeps the same rules the
 * backend validator enforces, so the editor never offers a state the server will reject.
 */

export const DEFAULT_CLIP_SECONDS = 2.5;
export const DEFAULT_TRANSITION = { type: 'dissolve', duration: 0.6 } as const;

let sequence = 0;
export const newId = (prefix: string) => `${prefix}${Date.now().toString(36)}${(sequence++).toString(36)}`.slice(0, 40);

export const emptyVariant = (name: string): TimelineVariant => ({ name, clips: [], transitions: [], text: [], audio: null });

export const totalDuration = (variant: TimelineVariant) =>
  Math.round(variant.clips.reduce((sum, clip) => sum + clip.duration, 0) * 1000) / 1000;

/** Start time of every clip, in order. */
export const clipStarts = (variant: TimelineVariant) => {
  let at = 0;
  return variant.clips.map((clip) => {
    const start = at;
    at += clip.duration;
    return Math.round(start * 1000) / 1000;
  });
};

const presetFor = (effect: ClipEffect | null | undefined, presets: VideoEffectPreset[]) =>
  effect && 'preset' in effect ? presets.find((p) => p.slug === effect.preset) : undefined;

/** Why a clip cannot be linked to the next photo, or null when it can. */
export function linkBlockReason(variant: TimelineVariant, index: number, presets: VideoEffectPreset[]): string | null {
  if (index < 0 || index >= variant.clips.length - 1) return 'There is no next photo to link to.';
  if (presetFor(variant.clips[index].effect, presets)?.blocksLinking) {
    return 'Remove this effect before linking the next photo as the last frame.';
  }
  return null;
}

/** Why an effect cannot go on a clip of this scene, or null when it can. */
export function effectBlockReason(preset: VideoEffectPreset, scene: 'interior' | 'exterior' | 'unknown'): string | null {
  if (scene === 'unknown' || preset.sceneTypes.includes('any') || preset.sceneTypes.includes(scene)) return null;
  return `${preset.name} works on ${preset.sceneTypes.join(' or ')} photos only.`;
}

/** Drop dangling links and transitions after any structural change. */
function tidy(variant: TimelineVariant): TimelineVariant {
  const clips = variant.clips.map((clip, i) =>
    i === variant.clips.length - 1 && clip.linkedToNext ? { ...clip, linkedToNext: false } : clip,
  );
  const lastId = clips[clips.length - 1]?.id;
  const ids = new Set(clips.map((c) => c.id));
  const linked = new Set(clips.filter((c) => c.linkedToNext).map((c) => c.id));
  const transitions = variant.transitions
    .filter((t) => ids.has(t.afterClipId) && t.afterClipId !== lastId)
    .map((t) => (linked.has(t.afterClipId) ? { ...t, type: 'cut', duration: 0 } : t));
  const total = clips.reduce((sum, c) => sum + c.duration, 0);
  const text = variant.text
    .filter((t) => t.start < total)
    .map((t) => (t.start + t.duration > total ? { ...t, duration: Math.max(0.5, total - t.start) } : t));
  return { ...variant, clips, transitions, text };
}

export function addClips(variant: TimelineVariant, mediaIds: string[], at = variant.clips.length): TimelineVariant {
  const added: TimelineClip[] = mediaIds.map((mediaId) => ({
    id: newId('c'), mediaId, duration: DEFAULT_CLIP_SECONDS, crop: null, effect: null, linkedToNext: false,
  }));
  const clips = [...variant.clips.slice(0, at), ...added, ...variant.clips.slice(at)];
  return tidy({ ...variant, clips });
}

export function moveClip(variant: TimelineVariant, from: number, to: number): TimelineVariant {
  if (from === to || from < 0 || to < 0 || from >= variant.clips.length || to >= variant.clips.length) return variant;
  const clips = [...variant.clips];
  const [moved] = clips.splice(from, 1);
  clips.splice(to, 0, moved);
  // Moving a photo breaks the "next photo" relationship around both positions.
  const touched = new Set([from - 1, from, to - 1, to].filter((i) => i >= 0));
  return tidy({ ...variant, clips: clips.map((c, i) => (touched.has(i) ? { ...c, linkedToNext: false } : c)) });
}

export function removeClip(variant: TimelineVariant, clipId: string): TimelineVariant {
  const index = variant.clips.findIndex((c) => c.id === clipId);
  if (index < 0) return variant;
  const clips = variant.clips.filter((c) => c.id !== clipId)
    .map((c, i) => (i === index - 1 ? { ...c, linkedToNext: false } : c));
  return tidy({ ...variant, clips });
}

export function duplicateClip(variant: TimelineVariant, clipId: string): TimelineVariant {
  const index = variant.clips.findIndex((c) => c.id === clipId);
  if (index < 0) return variant;
  const copy = { ...variant.clips[index], id: newId('c'), linkedToNext: false };
  const clips = [...variant.clips.slice(0, index + 1), copy, ...variant.clips.slice(index + 1)];
  return tidy({ ...variant, clips });
}

export function setClipDuration(variant: TimelineVariant, clipId: string, seconds: number, min = 1.5, max = 15): TimelineVariant {
  const duration = Math.round(Math.min(max, Math.max(min, seconds)) * 1000) / 1000;
  return tidy({ ...variant, clips: variant.clips.map((c) => (c.id === clipId ? { ...c, duration } : c)) });
}

/** Selecting a new effect replaces the previous one; a linking-blocking effect unlinks the clip. */
export function setEffect(variant: TimelineVariant, clipId: string, effect: ClipEffect | null, presets: VideoEffectPreset[]): TimelineVariant {
  const blocks = Boolean(presetFor(effect, presets)?.blocksLinking);
  const clips = variant.clips.map((c) =>
    c.id === clipId ? { ...c, effect, linkedToNext: blocks ? false : c.linkedToNext } : c,
  );
  return tidy({ ...variant, clips });
}

export function setLinked(variant: TimelineVariant, clipId: string, linked: boolean, presets: VideoEffectPreset[]):
  { variant: TimelineVariant; error: string | null } {
  const index = variant.clips.findIndex((c) => c.id === clipId);
  if (index < 0) return { variant, error: 'Clip not found.' };
  if (linked) {
    const reason = linkBlockReason(variant, index, presets);
    if (reason) return { variant, error: reason };
  }
  const clips = variant.clips.map((c, i) => (i === index ? { ...c, linkedToNext: linked } : c));
  return { variant: tidy({ ...variant, clips }), error: null };
}

export function setTransition(variant: TimelineVariant, afterClipId: string, type: string, duration: number = DEFAULT_TRANSITION.duration): TimelineVariant {
  const others = variant.transitions.filter((t) => t.afterClipId !== afterClipId);
  return tidy({ ...variant, transitions: [...others, { afterClipId, type, duration: type === 'cut' ? 0 : duration }] });
}

/**
 * Snap clip lengths so every cut lands on a beat. Each clip takes the beat closest to its
 * natural end, never shorter than `min`. Clips keep their order and roughly their length.
 */
export function snapToBeats(durations: number[], beats: number[], min = 1.5): number[] {
  if (beats.length < 2) return durations;
  const sorted = [...beats].sort((a, b) => a - b);
  const out: number[] = [];
  let at = 0;
  for (const duration of durations) {
    const target = at + duration;
    const candidates = sorted.filter((b) => b - at >= min - 1e-6);
    if (candidates.length === 0) {
      out.push(duration);
      at = target;
      continue;
    }
    const best = candidates.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
    out.push(Math.round((best - at) * 1000) / 1000);
    at = best;
  }
  return out;
}
