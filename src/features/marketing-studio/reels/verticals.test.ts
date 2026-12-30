// @vitest-environment jsdom
import { readRecovery, writeRecovery } from './reelRecovery';
import { afterAll, describe, expect, it } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beatTour, defaultHost, allRecipes, presenterMotion, templateClips, verticalById, verticalCards } from './verticals';
import {
  asTemplate,
  duration,
  indexAt,
  minimumShot,
  samplePath,
  shotLimit,
  sourceWindow,
  startAt,
  takeTimeline,
  validRecipe,
} from './reelModel';
import plans from './storyboards.json';

const stills = new Set<number>();
const orders: { id: number; title: string; timeline: ReturnType<typeof takeTimeline> }[] = [];
describe('Verticals production catalog', () => {
  it('keeps all 19 Beat tour shots in order with the four-second billiards cue at 12 seconds', () => {
    expect(verticalById.get(9001)).toBe(beatTour);
    const { recipe } = beatTour;
    expect(recipe).toMatchObject({ name: 'Beat tour', sound: 'pulse', bpm: 120, showText: false });
    expect(duration(recipe)).toBe(26);
    expect(recipe.shots.map(s => s.sec)).toEqual([4, 2.5, 0.5, 1.5, 1, 1, 1, 0.5, 4, 0.5, 1, 1, 1, 0.5, 1, 1, 1, 1, 2]);
    expect(recipe.shots.map(s => s.demoStill)).toEqual(Array.from({ length: 19 }, (_, i) => i + 1));
    expect(startAt(recipe, 8)).toBe(12);
    expect(recipe.shots[8]).toMatchObject({ sec: 4, room: 'Billiards room' });
    for (const shot of recipe.shots) {
      expect(Number.isInteger(shot.sec * recipe.bpm / 60)).toBe(true);
      expect(shot.source).toBeUndefined();
    }
    expect(templateClips(recipe.id)).toEqual([]);
  });
  it('allows nineteen shots and half-second cuts only for Beat tour', () => {
    const { recipe } = beatTour;
    expect(shotLimit(recipe)).toBe(19);
    expect(minimumShot(recipe)).toBe(0.5);
    expect(validRecipe({ ...recipe, shots: [...recipe.shots, recipe.shots[0]] })).toBe(false);
    expect(validRecipe({ ...recipe, shots: [{ ...recipe.shots[0], sec: 0.4 }] })).toBe(false);
    for (const r of allRecipes.filter(r => r.id !== recipe.id)) {
      expect(shotLimit(r)).toBe(12);
      expect(minimumShot(r)).toBe(1);
    }
  });
  it('keeps the first 100 story templates timed and editable without automatic transitions', () => {
    const stories = verticalCards.filter((card) => card.recipe.id <= 1110);
    expect(stories).toHaveLength(100);
    expect(new Set(stories.map((card) => card.recipe.name)).size).toBe(100);
    for (const { recipe, propertyCheck } of stories) {
      expect(duration(recipe)).toBe(30);
      expect([6, 8]).toContain(recipe.shots.length);
      if (recipe.shots.length === 6) expect(propertyCheck?.trim()).toBeTruthy();
      for (const shot of recipe.shots) {
        expect(shot.fx).toBe('cut');
        expect(shot.sec).toBeGreaterThanOrEqual(1.5);
        expect(shot.sec).toBeLessThanOrEqual(15);
        expect(shot.room?.trim()).toBeTruthy();
        expect(shot.line.trim()).toBeTruthy();
        expect(shot.motion).not.toMatch(/undefined/);
      }
    }
  });
  it('keeps identifiers stable across both libraries', () => {
    expect(verticalCards).toHaveLength(188);
    expect(allRecipes).toHaveLength(201);
    expect(new Set(allRecipes.map((r) => r.id)).size).toBe(201);
    expect(verticalCards.filter((c) => c.host)).toHaveLength(53);
    expect(verticalCards.filter((c) => c.group === 'House')).toHaveLength(50);
    expect(verticalCards.filter((c) => c.group === 'Drone')).toHaveLength(10);
    expect(verticalCards.filter((c) => c.group === 'Camera')).toHaveLength(20);
  });
  it.each(allRecipes)('$id $name loads, validates, and reopens with the original timing', (r) => {
    const restored = JSON.parse(JSON.stringify(r));
    expect(validRecipe(restored)).toBe(true);
    const key = 'restore:' + r.id;
    const projectId = crypto.randomUUID();
    expect(writeRecovery(key, { recipe: r, editIds: [], version: 2, projectId })).toBe(true);
    expect(readRecovery(key, projectId, 2)?.recipe).toEqual(restored);
    expect(readRecovery(key, projectId, 3)).toBeUndefined();
    writeRecovery(key);
    expect(validRecipe(asTemplate(r, 'Layout'))).toBe(true);
    const card = verticalById.get(r.id);
    if (card && verticalCards.includes(card)) {
      const plan = plans.find((p) => p.id === r.id - 1000);
      expect(duration(r)).toBe(plan.seconds);
      expect(card.recipe.shots.length).toBe(r.loop ? 8 : plan.beats.length);
      if (r.loop) {
        expect(r.shots[0].sec).toBe(4);
        expect(r.shots.at(-1).sec).toBe(5);
        expect(r.shots.at(-1).room).toBe(r.shots[0].room);
      }
      const jpg = readFileSync(join('public', card.cover));
      expect(jpg.readUInt16BE()).toBe(0xffd8);
      expect(jpg.readUInt16BE(jpg.length - 2)).toBe(0xffd9);
    }
    const host = defaultHost(r.id);
    const choices = r.shots.map((shot, i) => {
      expect(indexAt(r, startAt(r, i))).toBe(i);
      expect(indexAt(r, startAt(r, i + 1) - 0.01)).toBe(i);
      for (const rate of [0.25, 1, 4]) {
        const w = sourceWindow({ ...shot, speed: rate }, 5);
        expect(w.span).toBeGreaterThan(0);
        expect(w.trim + w.span).toBeLessThan(5);
      }
      if (!stills.has(shot.clip)) {
        expect(
          readFileSync(join('public', samplePath(shot.clip, 'mp4')))
            .subarray(4, 8)
            .toString(),
        ).toBe('ftyp');
        expect(readFileSync(join('public', samplePath(shot.clip))).readUInt16BE()).toBe(0xffd8);
        stills.add(shot.clip);
      }
      if (card) {
        expect(shot.motion).toBeTruthy();
        expect(shot.motion).not.toMatch(/undefined|null/);
      }
      return {
        mediaId: 'm' + (i + 1),
        motion:
          shot.motion ||
          'Move slowly toward the focal point. Keep the structure, dimensions and furnishings unchanged.',
        presenter: host,
      };
    });
    // Only continuous-tour templates are part of the worker order fixtures.
    if (card === beatTour) return;
    const timeline = takeTimeline(choices);
    const clips = timeline.variants[0].clips;
    expect(clips.map((c) => c.mediaId)).toEqual(choices.map((c) => c.mediaId));
    expect(new Set(clips.map((c) => c.id)).size).toBe(r.shots.length);
    expect(clips.every((c) => c.duration === 5 && !!c.effect)).toBe(true);
    if (card?.host) {
      for (const mode of ['male', 'female', 'portrait'] as const) {
        const presenter = mode === 'portrait' ? { mode, assetId: 'private', consent: true } : { mode };
        const adapted = takeTimeline(
          choices.map((v, i) => ({ ...v, motion: presenterMotion(v.motion, presenter, r, i), presenter })),
        );
        expect(
          adapted.variants[0].clips.every(
            (c) => c.effect && 'prompt' in c.effect && c.effect.presenter?.mode === mode,
          ),
        ).toBe(true);
      }
    }
    orders.push({ id: r.id, title: r.name, timeline });
  });
  it('rejects incomplete or conflicting takes', () => {
    expect(() => takeTimeline([{ mediaId: 'p', motion: ' ' }])).toThrow();
    expect(() => takeTimeline([{ mediaId: 'p', motion: 'walk', presenter: { mode: 'portrait' } }])).toThrow();
    expect(() =>
      takeTimeline([{ mediaId: 'p', motion: 'walk', preset: 'slow-glide', presenter: { mode: 'male' } }]),
    ).toThrow();
  });
});
afterAll(() => {
  if (process.env.STUDIO_TEST_ORDERS) writeFileSync(process.env.STUDIO_TEST_ORDERS, JSON.stringify(orders));
});
