import { describe, expect, it } from 'vitest';
import { pickForMe, scenePhotos } from './pickForMe';
import {
  addClips, clipStarts, duplicateClip, effectBlockReason, emptyVariant, moveClip, removeClip,
  setClipDuration, setEffect, setLinked, setTransition, snapToBeats, totalDuration,
} from './timeline';
import type { ScenePhoto, VideoEffectPreset } from './types';

const preset = (slug: string, blocksLinking: boolean, sceneTypes: VideoEffectPreset['sceneTypes'] = ['any']): VideoEffectPreset => ({
  slug, name: slug, category: 'motion', description: '', sceneTypes, blocksLinking, hasSample: false,
});
const presets = [preset('sky-lift-reveal', true, ['exterior']), preset('gentle-breeze', false), preset('fireplace-glow', false, ['interior'])];
const three = () => addClips(emptyVariant('Video 1'), ['file:1', 'file:2', 'file:3']);

describe('timeline edits', () => {
  it('adds clips and reports start times and total length', () => {
    const v = three();
    expect(v.clips.map((c) => c.mediaId)).toEqual(['file:1', 'file:2', 'file:3']);
    expect(clipStarts(v)).toEqual([0, 2.5, 5]);
    expect(totalDuration(v)).toBe(7.5);
  });

  it('refuses to link the last clip or a clip with a linking-blocking effect', () => {
    let v = three();
    expect(setLinked(v, v.clips[2].id, true, presets).error).toMatch(/no next photo/);
    v = setEffect(v, v.clips[0].id, { preset: 'sky-lift-reveal' }, presets);
    expect(setLinked(v, v.clips[0].id, true, presets).error).toMatch(/Remove this effect/);
    const ok = setLinked(v, v.clips[1].id, true, presets);
    expect(ok.error).toBeNull();
    expect(ok.variant.clips[1].linkedToNext).toBe(true);
  });

  it('a new effect replaces the old one and a blocking effect unlinks the clip', () => {
    let v = setLinked(three(), '', true, presets).variant;
    v = setLinked(v, v.clips[0].id, true, presets).variant;
    v = setEffect(v, v.clips[0].id, { preset: 'gentle-breeze' }, presets);
    expect(v.clips[0]).toMatchObject({ effect: { preset: 'gentle-breeze' }, linkedToNext: true });
    v = setEffect(v, v.clips[0].id, { preset: 'sky-lift-reveal' }, presets);
    expect(v.clips[0]).toMatchObject({ effect: { preset: 'sky-lift-reveal' }, linkedToNext: false });
    v = setEffect(v, v.clips[0].id, { prompt: 'slow push toward the door' }, presets);
    expect(v.clips[0].effect).toEqual({ prompt: 'slow push toward the door' });
  });

  it('linked seams become cuts and dangling transitions are dropped', () => {
    let v = three();
    v = setTransition(v, v.clips[0].id, 'whip-pan', 0.5);
    v = setLinked(v, v.clips[0].id, true, presets).variant;
    expect(v.transitions).toEqual([{ afterClipId: v.clips[0].id, type: 'cut', duration: 0 }]);
    v = removeClip(v, v.clips[1].id);
    expect(v.clips[0].linkedToNext).toBe(false);
    v = setTransition(v, v.clips[1].id, 'dissolve');
    expect(v.transitions.find((t) => t.afterClipId === v.clips[1].id)).toBeUndefined();
  });

  it('moving or duplicating a clip never leaves a stale link', () => {
    let v = setLinked(three(), '', true, presets).variant;
    v = setLinked(v, v.clips[0].id, true, presets).variant;
    const moved = moveClip(v, 0, 2);
    expect(moved.clips.map((c) => c.mediaId)).toEqual(['file:2', 'file:3', 'file:1']);
    expect(moved.clips.some((c) => c.linkedToNext)).toBe(false);
    const dup = duplicateClip(v, v.clips[0].id);
    expect(dup.clips).toHaveLength(4);
    expect(dup.clips[1].mediaId).toBe('file:1');
    expect(dup.clips[1].linkedToNext).toBe(false);
  });

  it('clamps clip lengths and trims text past the new end', () => {
    let v = three();
    v = { ...v, text: [{ id: 't1', content: 'Hi', start: 6, duration: 1.5, style: 'kinetic-rise', position: 'bottom' }] };
    v = setClipDuration(v, v.clips[2].id, 99);
    expect(v.clips[2].duration).toBe(15);
    v = setClipDuration(v, v.clips[2].id, 0.2);
    expect(v.clips[2].duration).toBe(1.5);
    expect(v.text[0]).toMatchObject({ start: 6, duration: 0.5 });
  });

  it('says when an effect does not fit the scene', () => {
    expect(effectBlockReason(presets[0], 'interior')).toMatch(/exterior photos only/);
    expect(effectBlockReason(presets[0], 'exterior')).toBeNull();
    expect(effectBlockReason(presets[1], 'interior')).toBeNull();
    expect(effectBlockReason(presets[2], 'unknown')).toBeNull();
  });
});

describe('beat snapping', () => {
  const beats = Array.from({ length: 40 }, (_, i) => i * 0.5);

  it('lands every cut on a beat without going under the minimum', () => {
    const out = snapToBeats([2.3, 2.6, 1.2, 3.1], beats);
    let at = 0;
    for (const d of out) {
      at += d;
      expect(beats).toContain(Math.round(at * 1000) / 1000);
      expect(d).toBeGreaterThanOrEqual(1.5);
    }
  });

  it('leaves durations alone without a beat map', () => {
    expect(snapToBeats([2, 3], [])).toEqual([2, 3]);
  });
});

describe('pick for me', () => {
  const photos: ScenePhoto[] = [
    { mediaId: 'bed', scene: 'interior', room: 'bedroom' },
    { mediaId: 'kit1', scene: 'interior', room: 'kitchen' },
    { mediaId: 'yard', scene: 'exterior', room: 'backyard' },
    { mediaId: 'front', scene: 'exterior', isFront: true },
    { mediaId: 'kit2', scene: 'interior', room: 'kitchen' },
    { mediaId: 'living', scene: 'interior', room: 'living room' },
    { mediaId: 'side', scene: 'exterior' },
  ];

  it('opens and closes on the front and walks rooms in tour order', () => {
    const v = pickForMe(photos, { presets });
    expect(v.clips.map((c) => c.mediaId)).toEqual(['front', 'living', 'kit1', 'kit2', 'bed', 'yard', 'side', 'front']);
  });

  it('links same-room pairs, adds motion to middle outdoor shots and cuts linked seams', () => {
    const v = pickForMe(photos, { presets });
    const kit1 = v.clips.find((c) => c.mediaId === 'kit1')!;
    expect(kit1.linkedToNext).toBe(true);
    expect(v.transitions.find((t) => t.afterClipId === kit1.id)).toMatchObject({ type: 'cut' });
    expect(v.clips.filter((c) => c.effect).map((c) => c.mediaId)).toEqual(['yard', 'side']);
    expect(v.clips[0].effect).toBeNull();
    expect(v.clips[v.clips.length - 1].effect).toBeNull();
    expect(v.transitions).toHaveLength(v.clips.length - 1);
  });

  it('respects the photo budget and snaps to beats', () => {
    const many: ScenePhoto[] = Array.from({ length: 30 }, (_, i) => ({ mediaId: `p${i}`, scene: i % 5 ? 'interior' : 'exterior', room: 'living' }));
    const v = pickForMe(many, { maxPhotos: 14, beats: Array.from({ length: 200 }, (_, i) => i * 0.75) });
    expect(v.clips.length).toBeLessThanOrEqual(14);
    expect(v.clips.every((c) => Math.abs(c.duration / 0.75 - Math.round(c.duration / 0.75)) < 1e-6)).toBe(true);
  });

  it('returns an empty sequence for no photos', () => {
    expect(pickForMe([]).clips).toEqual([]);
  });

  it('never links two bedrooms, which are usually different rooms', () => {
    const v = pickForMe([
      { mediaId: 'front', scene: 'exterior', isFront: true },
      { mediaId: 'bed1', scene: 'interior', room: 'bedroom' },
      { mediaId: 'bed2', scene: 'interior', room: 'bedroom' },
    ], { presets });
    expect(v.clips.some((c) => c.linkedToNext)).toBe(false);
  });

  it('reads classifier scenes, ignoring low-confidence guesses', () => {
    const photos = scenePhotos(['a', 'b', 'c', 'd'], {
      a: { scene: 'front_exterior', place: 'exterior', confidence: 'high' },
      b: { scene: 'kitchen', place: 'interior', confidence: 'medium' },
      c: { scene: 'yard', place: 'exterior', confidence: 'low' },
    });
    expect(photos).toEqual([
      { mediaId: 'a', scene: 'exterior', room: 'front exterior', isFront: true },
      { mediaId: 'b', scene: 'interior', room: 'kitchen', isFront: false },
      { mediaId: 'c', scene: 'unknown' },
      { mediaId: 'd', scene: 'unknown' },
    ]);
    expect(pickForMe(photos, { presets }).clips[0].mediaId).toBe('a');
  });
});
