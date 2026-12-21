import { describe, expect, it } from 'vitest';
import { hasEffectSample } from '@/features/studio-video/effectSamples';
import { recipes, samples } from './recipes';
import {
  duration,
  indexAt,
  startAt,
  asTemplate,
  fromPlan,
  sourceWindow,
  takeTimeline,
  validRecipe,
  type Recipe,
} from './reelModel';

describe('the reel library', () => {
  it('includes twelve distinct, playable sequences using shipped video clips', () => {
    expect(recipes.length).toBeGreaterThanOrEqual(12);
    expect(new Set(recipes.map((r) => r.shots.map((s) => s.clip).join('-'))).size).toBe(recipes.length);
    for (const r of recipes) {
      expect(validRecipe(r)).toBe(true);
      expect(duration(r)).toBeGreaterThanOrEqual(5);
      expect(duration(r)).toBeLessThanOrEqual(30);
      for (const [index, s] of r.shots.entries()) {
        expect(indexAt(r, startAt(r, index))).toBe(index);
        expect(hasEffectSample(samples[s.clip])).toBe(true);
        expect(sourceWindow(s, 5).span).toBeGreaterThan(1);
      }
      expect(indexAt(r, duration(r))).toBe(r.shots.length - 1);
    }
  });
  it('keeps client data, signed URLs and accepted work out of personal templates', () => {
    const r: Recipe = {
      ...recipes[0],
      name: 'Private home',
      brief: 'Private brief',
      shots: [
        {
          ...recipes[0].shots[0],
          source: { id: 'Private ID', name: 'Private name', kind: 'social', duration: 7 },
          line: 'Private caption',
          motion: 'Private prompt',
        },
        {
          ...recipes[0].shots[1],
          source: {
            id: 'Private key',
            workspace: 'Private job',
            name: 'Private title',
            kind: 'generated',
            duration: 5,
          },
        },
      ],
    };
    const safe = asTemplate(r, 'My tour');
    expect(validRecipe(safe)).toBe(true);
    expect(JSON.stringify(safe)).not.toContain('Private');
    expect(safe.shots.map((s) => s.sec)).toEqual(r.shots.map((s) => s.sec));
  });
  it('rejects out-of-bounds or corrupt saved projects', () => {
    for (const changes of [
      { shots: [] },
      { shots: [{ ...recipes[0].shots[0], sec: -1 }] },
      { bpm: 1e7 },
      { shots: [{ clip: 88 }] },
      { accent: 'url(x)' },
    ]) {
      expect(validRecipe({ ...recipes[0], ...changes })).toBe(false);
    }
  });
  it('honors requested speed and keeps both trim points inside the source', () => {
    const s = { ...recipes[0].shots[0], sec: 2, trim: 1, speed: 1.5 };
    expect(sourceWindow(s, 10)).toMatchObject({ trim: 1, span: 3, rate: 1.5 });
    const { trim, span } = sourceWindow({ ...s, trim: 86 }, 5);
    expect(trim + span).toBeLessThan(5);
    expect(span).toBeGreaterThan(0);
  });
  it('converts Robbie directions to editable caption, duration, transition and motion layers', () => {
    const r = fromPlan(
      {
        title: 'Use this',
        summary: 'Tour',
        accent: '#103049',
        pages: [],
        shots: [
          {
            id: 'first',
            title: 'Porch',
            caption: 'Come on in',
            motion: 'Move right',
            duration: 3.5,
            transition: 'dissolve',
            assetIndex: 1,
            audio: 'Foley',
          },
        ],
      },
      recipes[0].shots,
      recipes[0],
    );
    expect(r.shots[0]).toMatchObject({
      clip: recipes[0].shots[1].clip,
      line: 'Come on in',
      fx: 'fade',
      motion: 'Move right',
      sec: 3.5,
    });
  });
  it('builds five-second generation takes, leaving rapid cuts, score and captions in the edit', () => {
    const timeline = takeTimeline([
      { mediaId: 'file:7', preset: 'slow-glide', motion: '' },
      { mediaId: 'file:2', motion: 'Approach the door' },
    ]);
    expect(timeline).toMatchObject({
      version: 2,
      resolution: '1080p',
      format: 'portrait',
      variants: [
        {
          audio: null,
          text: [],
          clips: [
            { mediaId: 'file:7', duration: 5, effect: { preset: 'slow-glide' } },
            { mediaId: 'file:2', duration: 5, effect: { prompt: 'Approach the door' } },
          ],
        },
      ],
    });
    expect(timeline.variants[0].clips[0].id).not.toBe(timeline.variants[0].clips[1].id);
  });
});
