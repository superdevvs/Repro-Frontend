// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { createMotion } from './motion';
import { type Recipe } from './reelModel';
import { verticalById } from './verticals';

function paint(recipe: Recipe, scale = 1) {
  const text: { line: string; x: number; y: number; font: string; alignment: string }[] = [];
  // No video in this fixture. A missing source gets one opaque fallback on each pass.
  // Additional overlays, including a banner behind the disclosure, would change this list.
  const fills: string[] = [];
  const context = {
    font: '', textAlign: '', fillStyle: '',
    scale: vi.fn(), save: vi.fn(), restore: vi.fn(), strokeText: vi.fn(),
    fillRect() { fills.push(this.fillStyle); },
    fillText(line: string, x: number, y: number) {
      text.push({ line, x, y, font: this.font, alignment: this.textAlign });
    },
    measureText(line: string) { return { width: line.length * 13 }; },
  };
  const canvas = document.createElement('canvas');
  Object.defineProperty(canvas, 'getContext', { value: () => context });
  const stage = createMotion(canvas, {}, scale);
  stage.draw(recipe, 2, false, true);
  stage.dispose();
  return { text, fills };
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
