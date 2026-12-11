import { emptyVariant, newId, totalDuration } from './timeline';
import { pickForMe } from './pickForMe';
import type { TimelineAudio, TimelineText, TimelineVariant, VideoEffectPreset, VideoTimeline } from './types';

/** Editor-level operations on the whole timeline (variants, text, audio). All pure. */

export const MAX_VARIANTS = 3;
export const TEXT_MIN_SECONDS = 0.8;

export function newTimeline(mediaIds: string[], presets: VideoEffectPreset[] = []): VideoTimeline {
  const variant = mediaIds.length
    ? { ...pickForMe(mediaIds.map((mediaId) => ({ mediaId, scene: 'unknown' as const })), { presets }), name: 'Video 1' }
    : emptyVariant('Video 1');
  return { version: 2, format: 'portrait', branding: 'unbranded', resolution: '1080p', variants: [variant] };
}

/** Drop clips (and their links, transitions) whose photo left the project. */
export function pruneTimeline(timeline: VideoTimeline, mediaIds: string[]): VideoTimeline {
  const keep = new Set(mediaIds);
  return {
    ...timeline,
    variants: timeline.variants.map((variant) => {
      const clips = variant.clips.filter((c) => keep.has(c.mediaId));
      const ids = new Set(clips.map((c) => c.id));
      const lastId = clips[clips.length - 1]?.id;
      const fixed = clips.map((c, i) => {
        const next = clips[i + 1];
        const original = variant.clips.findIndex((o) => o.id === c.id);
        // A link survives only if the photo it linked to is still directly after it.
        const stillAdjacent = next && variant.clips[original + 1]?.id === next.id;
        const linkedToNext = c.linkedToNext && !stillAdjacent ? false : c.linkedToNext;
        const effect = c.effect && 'preset' in c.effect && c.effect.referenceMediaIds?.some(id => !keep.has(id)) ? null : c.effect;
        return linkedToNext === c.linkedToNext && effect === c.effect ? c : { ...c, linkedToNext, effect };
      });
      const total = clips.reduce((s, c) => s + c.duration, 0);
      return {
        ...variant,
        clips: fixed,
        transitions: variant.transitions.filter((t) => ids.has(t.afterClipId) && t.afterClipId !== lastId),
        text: variant.text.filter((t) => t.start < total),
      };
    }),
  };
}

export function addVariant(timeline: VideoTimeline, from: number): { timeline: VideoTimeline; index: number } {
  if (timeline.variants.length >= MAX_VARIANTS) return { timeline, index: from };
  const source = timeline.variants[from] ?? timeline.variants[0];
  const copy: TimelineVariant = {
    ...structuredClone(source),
    name: `Video ${timeline.variants.length + 1}`,
  };
  // Fresh ids so the copy is independent; transitions and text follow their clips.
  const idMap = new Map(copy.clips.map((c) => [c.id, newId('c')]));
  copy.clips = copy.clips.map((c) => ({ ...c, id: idMap.get(c.id)! }));
  copy.transitions = copy.transitions.map((t) => ({ ...t, afterClipId: idMap.get(t.afterClipId) ?? t.afterClipId }));
  copy.text = copy.text.map((t) => ({ ...t, id: newId('t') }));
  const variants = [...timeline.variants, copy];
  return { timeline: { ...timeline, variants }, index: variants.length - 1 };
}

export function removeVariant(timeline: VideoTimeline, index: number): VideoTimeline {
  if (timeline.variants.length <= 1) return timeline;
  const variants = timeline.variants.filter((_, i) => i !== index).map((v, i) => ({ ...v, name: /^Video \d$/.test(v.name) ? `Video ${i + 1}` : v.name }));
  return { ...timeline, variants };
}

/** Place a new text item at `at` seconds, trimmed to fit the video. */
export function addText(variant: TimelineVariant, at: number, style: string, content: string, position = 'bottom'): { variant: TimelineVariant; id: string | null } {
  const total = totalDuration(variant);
  if (total < TEXT_MIN_SECONDS) return { variant, id: null };
  const start = Math.max(0, Math.min(round(at), round(total - TEXT_MIN_SECONDS)));
  const duration = round(Math.min(2.5, total - start));
  const id = newId('t');
  const item: TimelineText = { id, content, start, duration, style, position };
  return { variant: { ...variant, text: [...variant.text, item].sort((a, b) => a.start - b.start) }, id };
}

/** Update a text item, keeping it inside the video and at least TEXT_MIN_SECONDS long. */
export function updateText(variant: TimelineVariant, id: string, patch: Partial<Omit<TimelineText, 'id'>>): TimelineVariant {
  const total = totalDuration(variant);
  return {
    ...variant,
    text: variant.text.map((t) => {
      if (t.id !== id) return t;
      const next = { ...t, ...patch };
      const start = round(Math.max(0, Math.min(next.start, total - TEXT_MIN_SECONDS)));
      const duration = round(Math.max(TEXT_MIN_SECONDS, Math.min(next.duration, total - start)));
      return { ...next, start, duration, content: next.content.slice(0, 120) };
    }).sort((a, b) => a.start - b.start),
  };
}

export const removeText = (variant: TimelineVariant, id: string): TimelineVariant =>
  ({ ...variant, text: variant.text.filter((t) => t.id !== id) });

export const DEFAULT_AUDIO: TimelineAudio = { trackId: null, uploadId: null, volume: 0.8, fadeIn: true, fadeOut: true, beatSync: true };

export function setAudio(variant: TimelineVariant, patch: Partial<TimelineAudio> | null): TimelineVariant {
  if (patch === null) return { ...variant, audio: null };
  return { ...variant, audio: { ...DEFAULT_AUDIO, ...variant.audio, ...patch } };
}

/** Studio workspace config fields derived from the timeline (the server validates both). */
export function configFields(timeline: VideoTimeline) {
  const longest = Math.max(0, ...timeline.variants.map(totalDuration));
  return {
    ratio: timeline.format === 'portrait' ? '9:16' as const : '16:9' as const,
    duration: Math.min(120, Math.max(5, Math.round(longest))),
  };
}

const round = (n: number) => Math.round(n * 1000) / 1000;
