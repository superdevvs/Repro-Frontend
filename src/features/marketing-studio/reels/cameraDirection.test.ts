import { expect, it } from 'vitest';
import { allVerticalCards, filmCard, orderTemplateId, previewFilms } from './verticals';

it('keeps the sea dolly zoom and the clockwise island orbit in the editable camera cues', () => {
  const sea = filmCard(1035)!.recipe.shots;
  expect(sea[2].motion).toMatch(/backward.*optically zooming in/i);
  expect(sea[3].motion).toMatch(/sea grows large behind the steady pillow/i);
  const brass = filmCard(1176)!.recipe.shots;
  expect(brass.every((shot) => shot.room === 'kitchen')).toBe(true);
  expect(brass.at(-2)?.motion).toMatch(/clockwise/i);
  expect(brass.at(-1)?.motion).toMatch(/finish the circuit/i);
});

it('keeps each property guide distinct, complete and safe for the continuous order prompt', () => {
  const cards = [...allVerticalCards, filmCard(1005, previewFilms(1005)[1].sha256)!];
  const guides = cards.map((card) => card.propertyCheck!);
  expect(new Set(guides).size).toBe(cards.length);
  for (const card of cards) {
    const guide = card.propertyCheck!;
    expect(guide.length, card.recipe.name).toBeLessThanOrEqual(500);
    expect(guide, card.recipe.name).not.toMatch(/@(image|video|audio)\s*\d+|https?:\/\//i);
    expect(orderTemplateId(card.recipe.id)).toBeGreaterThanOrEqual(1001);
  }
  expect(filmCard(1007)?.propertyCheck).toContain('flash follows the snap');
  expect(filmCard(1108)?.recipe.shots.at(-1)?.motion).toContain('garden arc');
  expect(filmCard(1192)?.propertyCheck).toContain('one height');
});
