import { describe, expect, it } from 'vitest';
import { createDesign, isVideoDesign, moveScene, totalDuration, type SocialMedia } from './editorModel';
import { captions, renderBlob, sceneAt } from './render';

const image: SocialMedia = { id: 'a', url: 'blob:photo', name: 'Dining room', kind: 'image' };
const clip: SocialMedia = { id: 'b', url: 'blob:clip', name: 'Walkthrough', kind: 'video', duration: 1.8 };

describe('Social Media Studio model', () => {
  it('keeps the full-resolution video canvas for Reels and Stories', () => {
    for (const format of ['story', 'reel'] as const) {
      const d = createDesign(format, [image, clip]);
      expect([d.width, d.height]).toEqual([1080, 1920]);
      expect(totalDuration(d)).toBeCloseTo(4.8);
      expect(isVideoDesign(d)).toBe(true);
    }
    expect(isVideoDesign(createDesign('story', [image]))).toBe(false);
    expect(isVideoDesign(createDesign('story', [clip]))).toBe(true);
  });

  it('uses one editable page for blank posts and converts multiple photos into a carousel', () => {
    expect(createDesign('custom')).toMatchObject({ template: 'blank', width: 1080, height: 1080 });
    expect(createDesign('image').scenes).toHaveLength(1);
    const d = createDesign('image', [image, image], { headline: 'Open House', eyebrow: 'My brand' });
    expect(d.format).toBe('carousel');
    expect(d.scenes[1].id).not.toEqual(d.scenes[0].id);
    expect(d.scenes[1]).toMatchObject({ eyebrow: 'My brand', headline: '' });
    expect(isVideoDesign(d)).toBe(false);
  });

  it('converts mixed sources to a Reel with no dropped clips', () => {
    const d = createDesign('carousel', [image, clip, image]);
    expect(d.format).toBe('reel');
    expect(d.scenes.map((s) => s.media?.id)).toEqual(['a', 'b', 'a']);
  });

  it('tracks the actual cover as clips move and ignores invalid drag positions', () => {
    const d = createDesign('reel', [image, clip, image]);
    const moved = moveScene(d, 0, 2);
    expect(d.cover).toBe(0);
    expect(moved.scenes[moved.cover]).toBe(d.scenes[0]);
    expect(moved.cover).toBe(2);
    expect(moveScene(moved, 1, 0).cover).toBe(2);
    expect(moveScene(d, -1, 2)).toBe(d);
    expect(moveScene(d, 0, 4)).toBe(d);
  });

  it('maps boundaries and trimmed scene durations for scrubbing and export', () => {
    const d = createDesign('reel', [image, clip]);
    expect(sceneAt(d, -1)).toEqual({ index: 0, elapsed: 0 });
    expect(sceneAt(d, 2.5)).toEqual({ index: 0, elapsed: 2.5 });
    expect(sceneAt(d, 3)).toEqual({ index: 1, elapsed: 0 });
    expect(sceneAt(d, 10)).toEqual({ index: 1, elapsed: 1.8 });
  });

  it('preserves silent gaps and carries fractional milliseconds in SRT', () => {
    const d = createDesign('reel', [image, image, clip]);
    d.scenes[0].duration = 59.99999;
    d.scenes[0].caption = 'Hello';
    d.scenes[2].caption = 'Next\n\nline';
    d.postCaption = 'Do not burn this copy in';
    expect(captions(d)).toBe(
      '1\n00:00:00,000 --> 00:01:00,000\nHello\n\n2\n00:01:03,000 --> 00:01:04,800\nNext\nline\n',
    );
  });

  it('rejects already-cancelled renders and invalid dimensions before reading media', async () => {
    const d = createDesign('reel', [image, clip]);
    const abort = new AbortController();
    abort.abort();
    await expect(renderBlob(d, { signal: abort.signal })).rejects.toMatchObject({ name: 'AbortError' });
    await expect(renderBlob({ ...d, width: 50000 })).rejects.toThrow('dimensions');
    await expect(renderBlob(d, { index: 3 })).rejects.toThrow('scene');
  });
});
