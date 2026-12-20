import { describe, expect, it } from 'vitest';
import { findPreset, initialConfig, reselectedConfig } from './presets';
import type { V4Media } from './types';

const photos = (length: number): V4Media[] => Array.from({ length }, (_, i) => ({ id: `file:${i + 1}`, fileId: i + 1, shootId: 1, name: `${i + 1}.jpg`, kind: 'image', url: '/photo.jpg', thumbnailUrl: '/photo.jpg' }));
const media = photos(52);
describe('V4 initial edit scope', () => {
  it('keeps every selected photo for a whole-shoot recipe', () => {
    for (const id of ['full-shoot', 'listing-ready', 'color-correction', 'decluttering', 'green-grass', 'twilight']) {
      const config = initialConfig(findPreset(id), media);
      expect(config.frames.map(f => f.mediaId)).toEqual(media.map(m => m.id));
      // Photo scope must not turn the unused video duration into an invalid API payload.
      expect(config.duration).toBe(30);
    }
  });
  it.each(['walkthrough', 'property-reel', 'social-teaser'])('uses the whole selected shoot in order for %s', id => {
    for (const count of [6, 7, 8, 9, 10, 11, 12, 13, 23, 24, 25, 52, 300]) {
      const selected = photos(count);
      const config = initialConfig(findPreset(id), selected);
      expect(config.frames.map(f => f.mediaId)).toEqual(selected.map(m => m.id));
      expect(config.duration).toBe(count * 5);
      expect(config.transition).toBe('none');
      expect(config.text.style).toBe('none');
      expect(config.frames.every(f => f.method === 'extend' && f.duration === 5)).toBe(true);
    }
  });
  it('keeps initial and expanded reels within the 300-photo workspace limit', () => {
    const preset = findPreset('walkthrough');
    const oversize = photos(301);
    const initial = initialConfig(preset, oversize);
    expect(initial.frames.map(frame => frame.mediaId)).toEqual(oversize.slice(0, 300).map(item => item.id));
    expect(initial.duration).toBe(1500);
    const expanded = reselectedConfig(preset, oversize, initialConfig(preset, media), media);
    expect(expanded.frames).toEqual(initial.frames);
    expect(expanded.duration).toBe(1500);
  });
  it('keeps scene order, per-frame choices and styling when adding sources to a draft', () => {
    const preset = findPreset('walkthrough');
    const source = media.slice(0, 8);
    const draft = initialConfig(preset, source, 'Preserve the floor plan');
    draft.frames = [draft.frames[4], draft.frames[2], draft.frames[1]];
    draft.frames[1].method = 'crop';
    draft.frames[1].prompt = 'Pan left';
    draft.transition = 'fade';
    draft.ratio = '16:9';
    draft.reviewedFrameIds = ['old:1:extend:9:16'];
    const next = reselectedConfig(preset, media.filter(item => item !== source[1]), draft, source, 4);
    expect(next.frames).toEqual([draft.frames[0], draft.frames[1],
      { mediaId: 'file:9', duration: 5, method: 'extend' }, { mediaId: 'file:10', duration: 5, method: 'extend' }]);
    expect(next).toMatchObject({ prompt: draft.prompt, ratio: '16:9', transition: 'fade', duration: 20, reviewedFrameIds: [] });
    expect(reselectedConfig(preset, source, draft, source)).toBe(draft);
  });
  it('adds to a custom photo batch while retaining adjustments and exclusions', () => {
    const preset = findPreset('virtual-staging');
    const draft = initialConfig(preset, media.slice(0, 5));
    draft.adjustments.roomType = 'bedroom';
    const next = reselectedConfig(preset, media, draft, media.slice(0, 6));
    expect(next.frames).toHaveLength(51);
    expect(next.frames.some(frame => frame.mediaId === media[5].id)).toBe(false);
    expect(next.adjustments.roomType).toBe('bedroom');
    expect(next.duration).toBe(30);
  });
  it('does not invent missing scenes for a short shoot', () => {
    const config = initialConfig(findPreset('walkthrough'), media.slice(0, 2));
    expect(config.duration).toBe(10);
    expect(config.frames).toHaveLength(2);
  });
  it('excludes uploaded video from the scene count', () => {
    const source: V4Media[] = [{ ...media[0], kind: 'video' }, ...media.slice(1, 4)];
    const config = initialConfig(findPreset('social-teaser'), source);
    expect(config.duration).toBe(15);
    expect(config.frames[0].mediaId).toBe('file:2');
  });
});
