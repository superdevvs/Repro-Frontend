import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyStartEffect, rememberStartEffect, takeStartEffect } from './startEffect';
import type { PhotoScene, TimelineVariant, VideoEffectPreset } from './types';

const preset = (slug: string, sceneTypes: string[], blocksLinking = false): VideoEffectPreset =>
  ({ slug, name: slug, category: 'motion', description: '', sceneTypes, blocksLinking, hasSample: false }) as VideoEffectPreset;
const variant = (linked = false): TimelineVariant => ({
  name: 'Video 1',
  clips: ['m1', 'm2', 'm3'].map((mediaId, i) => ({ id: `c${i + 1}`, mediaId, duration: 3, crop: null, effect: null, linkedToNext: linked && i === 1 })),
  transitions: [], text: [], audio: null,
}) as TimelineVariant;
const scene = (place: PhotoScene['place'], confidence = 'high'): PhotoScene => ({ scene: 'x', place, confidence });

describe('start effect', () => {
  beforeEach(() => sessionStorage.clear());

  it('is remembered for one project only', () => {
    rememberStartEffect('sky-lift-reveal');
    expect(takeStartEffect()).toBe('sky-lift-reveal');
    expect(takeStartEffect()).toBeNull();
  });

  it('expires when the project is not started soon after', () => {
    vi.useFakeTimers();
    rememberStartEffect('sky-lift-reveal');
    vi.advanceTimersByTime(16 * 60 * 1000);
    expect(takeStartEffect()).toBeNull();
    vi.useRealTimers();
  });

  it('goes on the first photo that suits it', () => {
    const exterior = preset('sky-lift-reveal', ['exterior']);
    const scenes = { m1: scene('interior'), m2: scene('exterior'), m3: scene('exterior') };
    const applied = applyStartEffect(variant(), exterior, scenes, [exterior]);
    expect(applied?.clipId).toBe('c2');
    expect(applied?.variant.clips.map((c) => c.effect)).toEqual([null, { preset: 'sky-lift-reveal' }, null]);
  });

  it('prefers a photo known to suit it over one that could not be read', () => {
    const interior = preset('fireplace-glow', ['interior']);
    const scenes = { m1: scene('interior', 'low'), m2: scene('exterior'), m3: scene('interior') };
    expect(applyStartEffect(variant(), interior, scenes, [interior])?.clipId).toBe('c3');
  });

  it('falls back to the first clip when the photos could not be read', () => {
    const exterior = preset('sky-lift-reveal', ['exterior']);
    expect(applyStartEffect(variant(), exterior, null, [exterior])?.clipId).toBe('c1');
  });

  it('unlinks a clip when the effect sets its last frame', () => {
    const reveal = preset('staging-reveal', ['interior'], true);
    const scenes = { m1: scene('exterior'), m2: scene('interior'), m3: scene('interior') };
    const applied = applyStartEffect(variant(true), reveal, scenes, [reveal]);
    expect(applied?.clipId).toBe('c2');
    expect(applied?.variant.clips[1].linkedToNext).toBe(false);
  });

  it('does nothing without photos on the timeline', () => {
    const any = preset('gentle-breeze', ['any']);
    expect(applyStartEffect({ ...variant(), clips: [] }, any, null, [any])).toBeNull();
  });
});
