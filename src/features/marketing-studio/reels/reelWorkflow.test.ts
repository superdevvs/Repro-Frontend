// @vitest-environment jsdom
import { it, expect, describe, afterEach } from 'vitest';
import { recipes } from './recipes';
import {
  fillSamples,
  cameras,
  deliveryBitrate,
  sourceWindow,
  validRecipe,
  fromPlan,
  type Source,
} from './reelModel';
import { recoveryKey, readRecovery, writeRecovery } from './reelRecovery';
import type { StudioPlan } from '../studioProject';

const walkthrough: Source = { kind: 'social', id: 'a', name: 'Walkthrough', duration: 6 };
const split = recipes[4];
const filled = fillSamples(split, [walkthrough]);
describe('using client footage', () => {
  it('divides a single walkthrough into contiguous moving cuts with separate split-screen windows', () => {
    let end = 0;
    expect(filled.shots).toHaveLength(4);
    expect(validRecipe(filled)).toBe(true);
    for (const shot of filled.shots) {
      const segment = sourceWindow(shot, walkthrough.duration);
      expect(shot.source).toEqual(walkthrough);
      expect(segment.trim).toBeCloseTo(end);
      expect(segment.rate).toBeGreaterThanOrEqual(0.25);
      end += segment.span;
    }
    expect(end).toBeCloseTo(walkthrough.duration - 0.05);
    const [first, second] = cameras(filled.shots, 0);
    expect(second.trim).toEqual(filled.shots[1].trim);
    expect(first.trim).not.toEqual(second.trim);
    expect(first.sec).toEqual(second.sec);
  });
  it('replaces only sample shots, leaves existing cuts intact and reports unusably short footage', () => {
    const other: Source = { ...walkthrough, id: 'b', duration: 15 };
    const partial = { ...split, shots: [filled.shots[0], ...split.shots.slice(1)] };
    const cut = fillSamples(partial, [other]);
    expect(cut.shots[0]).toBe(filled.shots[0]);
    expect(cut.shots.slice(1).every((s) => s.source?.id === 'b')).toBe(true);
    expect(() => fillSamples(split, [{ ...walkthrough, duration: 0.1 }])).toThrow('too short');
    expect(() => fillSamples(split, [])).toThrow('at least one');
  });
  it('keeps client trim, crop and audio in Robbie plans and rejects missing footage', () => {
    const asset = { ...filled.shots[1], focalX: 0.8, focalY: 0.4, zoom: 1.35, clipVolume: 0.5 };
    const plan: StudioPlan = {
      title: 'Home',
      summary: 'Listing',
      accent: '#121212',
      pages: [],
      shots: [
        {
          id: '1',
          assetIndex: 0,
          title: 'Welcome',
          caption: 'Step inside',
          duration: 3,
          motion: 'Glide',
          transition: 'dissolve',
          audio: 'music',
        },
      ],
    };
    const proposal = fromPlan(plan, [asset], filled);
    expect(proposal.shots[0]).toMatchObject({
      fx: 'fade',
      line: 'Step inside',
      source: walkthrough,
      trim: asset.trim,
      speed: asset.speed,
      zoom: 1.35,
      focalX: 0.8,
      focalY: 0.4,
      clipVolume: 0.5,
    });
    expect(() => fromPlan(plan, [], filled)).toThrow('missing');
    expect(validRecipe(proposal)).toBe(true);
    expect(validRecipe({ ...proposal, shots: [{ ...asset, zoom: 0 }] })).toBe(false);
    expect(validRecipe({ ...proposal, shots: [{ ...asset, focalX: 1.01 }] })).toBe(false);
  });
  it('budgets Social delivery below the 30 MB limit including audio', () => {
    expect(deliveryBitrate(60)).toBeLessThan(deliveryBitrate(10));
    for (const sec of [6, 30, 60, 90, 180]) {
      expect(((deliveryBitrate(sec) + 128000) * sec) / 8).toBeLessThan(30_000_000);
    }
  });
});
describe('reel recovery', () => {
  const projectId = '2f69f5b9-6f36-4994-9690-67126da541b1';
  const unsaved = { projectId, version: 0, recipe: filled, listingId: '55', editIds: ['accepted-id'] };
  afterEach(() => sessionStorage.clear());
  it('restores accepted edits to their original project in the same account and listing only', () => {
    const key = recoveryKey('client', undefined, '55');
    expect(writeRecovery(key, unsaved)).toBe(true);
    expect(readRecovery(key)).toEqual(unsaved);
    expect(readRecovery(recoveryKey('other', undefined, '55'))).toBeUndefined();
    expect(readRecovery(recoveryKey('client', undefined, '56'))).toBeUndefined();
    writeRecovery(key);
    expect(readRecovery(key)).toBeUndefined();
  });
  it('never replaces a newer server revision or accepts malformed state', () => {
    const key = recoveryKey('client', projectId);
    writeRecovery(key, { ...unsaved, version: 4 });
    expect(readRecovery(key, projectId, 4)?.listingId).toBe('55');
    expect(readRecovery(key, projectId, 5)).toBeUndefined();
    expect(readRecovery(key, 'unrelated', 4)).toBeUndefined();
    writeRecovery(key, { ...unsaved, recipe: { ...filled, shots: [] } });
    expect(readRecovery(key, projectId)).toBeUndefined();
    sessionStorage.setItem(key, '{');
    expect(readRecovery(key, projectId)).toBeUndefined();
  });
});
