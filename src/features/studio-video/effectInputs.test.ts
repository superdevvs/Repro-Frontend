import { describe, expect, it } from 'vitest';
import { effectInputsReady, needsEffectSetup } from './effectInputs';
import { newTimeline, pruneTimeline } from './editorOps';
import { applyStartEffect } from './startEffect';
import type { PresetClipEffect, VideoEffectPreset } from './types';

const compare: VideoEffectPreset = {
  slug: 'staging-compare', name: 'Staging Compare', category: 'interior_vfx',
  description: 'Show the original and staged photo.', sceneTypes: ['interior'],
  blocksLinking: true, hasSample: false, renderMode: 'render', input: { referenceCount: 1 },
};

describe('catalogue effect inputs', () => {
  it('requires every reference and refuses duplicates', () => {
    const recipe = { ...compare, input: { referenceCount: 2 as const } };
    expect(needsEffectSetup(recipe)).toBe(true);
    expect(effectInputsReady(recipe, { preset: recipe.slug, referenceMediaIds: ['', 'staged'] })).toBe(false);
    expect(effectInputsReady(recipe, { preset: recipe.slug, referenceMediaIds: ['staged', 'staged'] })).toBe(false);
    expect(effectInputsReady(recipe, { preset: recipe.slug, referenceMediaIds: ['room-2', 'room-3'] })).toBe(true);
  });

  it('selects a compatible clip without persisting an incomplete effect', () => {
    const variant = newTimeline(['front', 'room']).variants[0];
    const found = applyStartEffect(variant, compare, {
      front: { scene: 'front', place: 'exterior', confidence: 'high' },
      room: { scene: 'living', place: 'interior', confidence: 'high' },
    }, [compare]);
    expect(found?.variant).toBe(variant);
    expect(variant.clips[found?.index ?? -1].mediaId).toBe('room');
  });

  it('drops the affected preset when a referenced photo leaves the workspace', () => {
    const timeline = newTimeline(['room', 'staged']);
    const effect: PresetClipEffect = { preset: compare.slug, referenceMediaIds: ['staged'] };
    timeline.variants[0].clips[0].effect = effect;
    expect(pruneTimeline(timeline, ['room', 'staged']).variants[0].clips[0].effect).toEqual(effect);
    expect(pruneTimeline(timeline, ['room']).variants[0].clips[0].effect).toBeNull();
  });
});
