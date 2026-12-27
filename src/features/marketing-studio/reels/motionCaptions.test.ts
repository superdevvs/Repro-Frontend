// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { createMotion } from './motion';
import { type Recipe } from './reelModel';
import { allVerticalCards, approvedLoop, filmCard, templateClips, verticalById } from './verticals';

function paint(recipe: Recipe, scale = 1, time = 2) {
  const text: { line: string; x: number; y: number; font: string; alignment: string }[] = [];
  const opacity: number[] = [];
  // No video in this fixture. A missing source gets one opaque fallback on each pass.
  // Additional overlays, including a banner behind the disclosure, would change this list.
  const fills: string[] = [];
  const context = {
    font: '', textAlign: '', fillStyle: '', globalAlpha: 1,
    scale: vi.fn(), save: vi.fn(), restore: vi.fn(), strokeText: vi.fn(),
    fillRect() { fills.push(this.fillStyle); },
    fillText(line: string, x: number, y: number) {
      opacity.push(this.globalAlpha);
      text.push({ line, x, y, font: this.font, alignment: this.textAlign });
    },
    measureText(line: string) { return { width: line.length * 13 }; },
  };
  const canvas = document.createElement('canvas');
  Object.defineProperty(canvas, 'getContext', { value: () => context });
  const stage = createMotion(canvas, {}, scale);
  stage.draw(recipe, time, false, true);
  stage.dispose();
  return { text, fills, opacity };
}

function roof(): Recipe {
  const base = verticalById.get(1109).recipe;
  return {
    ...base,
    shots: [{
      ...base.shots[0], sec: 30, fx: 'cut',
      source: { kind: 'generated', id: 'clip', workspace: 'order', name: base.name, duration: 30 },
    }],
  };
}

it.each([1, 2])('keeps the center, capitalization and disclosure identical at scale %i', (scale) => {
  const { text, fills } = paint(roof(), scale);
  expect(text).toEqual([
    { line: 'Hold the roof of my model?', x: 270, y: 480, alignment: 'center', font: expect.stringContaining('26px Inter') },
    { line: 'Architectural model', x: 270, y: 702, alignment: 'center', font: expect.stringContaining('15px Inter') },
  ]);
  expect(fills).toEqual(paint({ ...roof(), showText: false }, scale).fills);
  expect(paint({ ...roof(), showText: false }, scale).text).toEqual([]);
});

it('centers wrapped lines and respects saved placement and typeface controls', () => {
  const recipe = roof();
  recipe.shots[0].line = 'Follow Milo through the kitchen and out to the pool.';
  const lines = paint(recipe).text.slice(0, -1);
  expect(lines.length).toBeGreaterThan(1);
  expect(lines.every((line) => line.x === 270 && line.alignment === 'center')).toBe(true);
  expect((lines[0].y + lines.at(-1).y) / 2).toBeCloseTo(480);
  const lower = paint({ ...recipe, placement: 'lower', font: 'serif' }).text;
  expect(lower[0].font).toContain('Georgia');
  expect(lower[0].y).toBeGreaterThan(540);
  expect(lower.at(-1).y).toBeLessThan(200);
  expect(paint({ ...recipe, placement: 'top' }).text[0].y).toBeLessThan(240);
});

it('keeps approved loop copy, cue timing and positions on every canvas size', () => {
  const loops = allVerticalCards.filter((card) => card.recipe.loop);
  expect(loops.length).toBeGreaterThan(0);
  for (const { recipe } of loops) {
    const { cues } = approvedLoop(recipe.id)!;
    expect(cues?.length).toBeGreaterThan(0);
    for (const [start, end, index, ratio, phrase] of cues!) {
      for (const scale of [1, 720 / 540, 2]) {
        const { text, opacity } = paint(recipe, scale, (start + end) / 2);
        expect(text.map((row) => row.line).join(' ')).toBe(phrase ?? recipe.shots[index].line);
        expect(text[0].font).toContain('800 25.5px Manrope');
        expect(text[0].x).toBe(270);
        expect((text[0].y + text.at(-1)!.y) / 2).toBeCloseTo(ratio * 960);
        expect(opacity[0]).toBe(1);
      }
    }
  }
});

it('fades Milo in and out at the original cue boundaries and leaves the loop seam clear', () => {
  const { recipe } = verticalById.get(1003)!;
  for (const time of [0, 0.65, 3.65, 4.4, 15.25, 25.95, 28.8, 30]) {
    expect(paint(recipe, 1, time).text).toEqual([]);
  }
  expect(paint(recipe, 1, 0.75).opacity[0]).toBeCloseTo(0.5);
  expect(paint(recipe, 1, 3.555).opacity[0]).toBeCloseTo(0.5);
  expect(paint(recipe, 1, 14).text[0].line).toBe('Today?');
  expect(paint(recipe, 1, 16).text[0].line).toBe('One open door.');
  expect(paint(recipe, 1, 25.5).text[0].line).toBe('I know that look.');
  const [, clean, legacy] = templateClips(1003);
  expect(paint(filmCard(1003, clean.sha256)!.recipe).text).toEqual([]);
  expect(paint(filmCard(1003, legacy.sha256)!.recipe).text[0].font).toContain('Inter');
});

it('preserves each edit over split cues and keeps captions attached when a shot changes length', () => {
  const recipe = structuredClone(verticalById.get(1003)!.recipe);
  recipe.shots[4].line = 'Our door is open.';
  recipe.placement = 'lower';
  recipe.font = 'serif';
  for (const time of [14, 15.25, 16]) {
    const { text } = paint(recipe, 1, time);
    expect(text).toHaveLength(1);
    expect(text[0]).toMatchObject({ line: recipe.shots[4].line, y: 624, font: expect.stringContaining('Georgia') });
  }
  recipe.shots[4].line = '';
  expect(paint(recipe, 1, 14).text).toHaveLength(0);
  recipe.shots[0].sec = 8;
  expect(paint(recipe, 1, 5).text[0].line).toBe(recipe.shots[0].line);
  recipe.shots.shift();
  expect(paint(recipe, 1, 1).text[0].line).toBe(recipe.shots[0].line);
});
