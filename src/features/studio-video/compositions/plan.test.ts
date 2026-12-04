import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEMO_VARIANT } from './demo';
import { planText, planVariant } from './plan';
import type { TimelineVariant } from '../types';

const clip = (id: string, duration: number, linkedToNext = false) => ({ id, mediaId: id, duration, linkedToNext });

describe('frame plan', () => {
  it('keeps every cut on its timeline second and the total unchanged by transitions', () => {
    const plan = planVariant(DEMO_VARIANT, 30);
    expect(plan.totalFrames).toBe(945);
    expect(plan.cuts.slice(0, 3)).toEqual([120, 210, 300]);
    // TransitionSeries length = sum of sequences minus overlaps; it must equal the timeline.
    const sequences = plan.clips.reduce((sum, c) => sum + c.sequenceFrames, 0);
    const overlaps = plan.transitions.reduce((sum, t) => sum + t.frames, 0);
    expect(sequences - overlaps).toBe(plan.totalFrames);
  });

  it('centres each transition on its cut', () => {
    const plan = planVariant(DEMO_VARIANT, 30);
    for (const t of plan.transitions) {
      const out = plan.clips[t.afterIndex];
      const transitionStart = out.startFrame + out.sequenceFrames - t.frames;
      const cut = plan.cuts[t.afterIndex];
      expect(Math.abs(transitionStart + t.frames / 2 - cut)).toBeLessThanOrEqual(0.5);
      expect(plan.clips[t.afterIndex + 1].startFrame).toBe(transitionStart);
    }
  });

  it('turns linked seams and cuts into hard cuts and clamps long transitions', () => {
    const variant: TimelineVariant = {
      name: 'v', text: [], audio: null,
      clips: [clip('a', 1.5, true), clip('b', 1.5), clip('c', 1.5), clip('d', 3)],
      transitions: [
        { afterClipId: 'a', type: 'dissolve', duration: 1 },
        { afterClipId: 'b', type: 'cut', duration: 0 },
        { afterClipId: 'c', type: 'whip-pan', duration: 2 },
      ],
    };
    const plan = planVariant(variant, 30);
    expect(plan.transitions).toEqual([{ afterIndex: 2, type: 'whip-pan', frames: 45 }]);
    // Two neighbouring transitions can never overlap inside one clip.
    for (const c of plan.clips) expect(c.sequenceFrames).toBeGreaterThanOrEqual(c.ownFrames);
  });

  it('clips text to the end of the video', () => {
    const variant: TimelineVariant = {
      name: 'v', clips: [clip('a', 2)], transitions: [], audio: null,
      text: [
        { id: 't1', content: 'x', start: 1.5, duration: 2, style: 'kinetic-rise', position: 'bottom' },
        { id: 't2', content: 'y', start: 3, duration: 1, style: 'kinetic-rise', position: 'bottom' },
      ],
    };
    expect(planText(variant, 60, 30).map((t) => [t.id, t.from, t.durationInFrames])).toEqual([['t1', 45, 15]]);
  });
});

describe('composition sources', () => {
  // React 18 appends "px" to bare numbers for `scale`, which Chrome rejects, silently freezing
  // every zoom. Scale values must be strings.
  it('never passes a bare number to the scale style', () => {
    const dir = path.resolve(__dirname);
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.tsx'))) {
      const offenders = readFileSync(path.join(dir, file), 'utf8').split('\n')
        .filter((line) => /\bscale: (?!String\(|`|'|")[^,\]}]/.test(line) && !/scale: \[/.test(line));
      expect(offenders, file).toEqual([]);
    }
  });
});
