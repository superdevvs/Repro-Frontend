import type { PhotoScene, TimelineVariant, VideoEffectPreset } from './types';
import { effectBlockReason, setEffect } from './timeline';
import { needsEffectSetup } from './effectInputs';

/**
 * An effect picked on the Video home is remembered while the photos are chosen and the project is
 * created, then applied once by the editor. Kept per browser tab and short-lived, so an abandoned
 * pick never lands on a later project.
 */
const KEY = 'studio-video:start-effect';
const MAX_AGE_MS = 15 * 60 * 1000;

export function rememberStartEffect(slug: string): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ slug, at: Date.now() }));
  } catch {
    // Private mode or a full store: the editor simply opens without the effect.
  }
}

/** The remembered effect, removed as it is read so it applies to one project only. */
export function takeStartEffect(): string | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    const saved = raw ? (JSON.parse(raw) as { slug?: unknown; at?: unknown }) : null;
    return saved && typeof saved.slug === 'string' && typeof saved.at === 'number' && Date.now() - saved.at < MAX_AGE_MS ? saved.slug : null;
  } catch {
    return null;
  }
}

/**
 * Put the effect on the first clip whose photo suits it (an exterior effect on the first exterior
 * photo). When the photos could not be read, or none suits, the first clip gets it: the user can
 * move it in one click. Returns null when there is nothing to apply it to.
 */
export function applyStartEffect(
  variant: TimelineVariant,
  preset: VideoEffectPreset,
  scenes: Record<string, PhotoScene> | null,
  presets: VideoEffectPreset[],
): { variant: TimelineVariant; clipId: string; index: number } | null {
  if (!variant.clips.length) return null;
  const placeOf = (mediaId: string) => {
    const found = scenes?.[mediaId];
    return found?.place && found.confidence !== 'low' ? found.place : 'unknown';
  };
  const known = variant.clips.findIndex((c) => placeOf(c.mediaId) !== 'unknown' && !effectBlockReason(preset, placeOf(c.mediaId)));
  const allowed = variant.clips.findIndex((c) => !effectBlockReason(preset, placeOf(c.mediaId)));
  const index = known >= 0 ? known : Math.max(0, allowed);
  const clip = variant.clips[index];
  const configured = needsEffectSetup(preset) || allowed < 0 ? variant : setEffect(variant, clip.id, { preset: preset.slug }, presets);
  return { variant: configured, clipId: clip.id, index };
}
