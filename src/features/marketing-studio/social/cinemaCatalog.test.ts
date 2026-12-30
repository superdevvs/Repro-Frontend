import { describe, expect, it } from 'vitest';
import { allVerticalCards, filmCard, previewFilms, templateClips } from '../reels/verticals';
import { ideas } from './templateArt';
import { arrange, cinemaCatalog, feedFormat, key, playable, tour } from './cinemaCatalog';

const extra = { ...ideas[1], id: 'c81' };
const artwork = [...ideas, extra];
const { wall, tours, featured } = cinemaCatalog(artwork);

describe('Cinema catalog', () => {
  it('keeps the curated opening, then includes every format and classic exactly once', () => {
    expect(wall.slice(0, 4).map(key)).toEqual(['p09', 'reel-1025', 'p17', 'reel-1035']);
    expect(wall[18] && key(wall[18])).toBe('private-tour');
    const expected = [...artwork, ...allVerticalCards].map(key);
    expect(wall.map(key).sort()).toEqual(expected.sort());
    expect(new Set(wall.map(key)).size).toBe(wall.length);
    expect(tours).toEqual(wall.filter(tour));
    expect(tours.map(key).sort()).toEqual(allVerticalCards.map(key).sort());
    expect(cinemaCatalog([...artwork, extra]).wall.map(key)).toEqual(wall.map(key));
  });

  it('mixes the full catalog with playable films in the hero and any remaining photo previews in the wall', () => {
    for (let start = 19; start + 24 <= wall.length; start += 24) {
      const formats = wall
        .slice(start, start + 24)
        .map((item) => (!tour(item) ? item.format : playable(item) ? 'film' : 'photo'));
      expect(formats).toEqual(expect.arrayContaining(['film', 'post', 'story', 'carousel']));
    }
    const heroFilms = featured.filter(tour);
    expect(heroFilms).toHaveLength(allVerticalCards.filter((c) => c.previewSrc || templateClips(c.recipe.id).length).length);
    const beatTour = heroFilms.find((item) => item.recipe.id === 9001);
    expect(feedFormat(beatTour!)).toEqual({ kind: 'reel', description: 'Reel, 26s' });
    expect(heroFilms.every(playable)).toBe(true);
    expect(new Set(featured.map(key)).size).toBe(featured.length);
  });

  it('distinguishes photos, slides, stories and still-only tours from playable Reels', () => {
    expect(new Set(wall.map((item) => feedFormat(item).kind))).toEqual(
      new Set(['post', 'story', 'carousel', 'reel', ...(tours.some(item => !playable(item)) ? ['preview'] : [])]),
    );
    for (const item of wall) {
      const format = feedFormat(item);
      expect(format.kind === 'reel').toBe(playable(item));
      if (!tour(item)) expect(format.kind).toBe(item.format);
      if (tour(item) && !playable(item)) expect(format.description).toContain('photo preview');
    }
  });

  it('shows loops only for the four approved Reels and retains every original film', () => {
    const loops = [1003, 1004, 1005, 1009];
    for (const { recipe } of allVerticalCards) {
      const clips = templateClips(recipe.id);
      if (!loops.includes(recipe.id)) {
        expect(clips).toEqual(previewFilms(recipe.id));
        for (const clip of clips) {
          expect(clip.loop).toBeFalsy();
          expect(filmCard(recipe.id, clip.sha256)?.recipe.showText !== false).toBe(!clip.clean);
        }
        continue;
      }
      const [story, clean, ...previous] = clips;
      expect(story.loop).toBe(true);
      expect(clean).toMatchObject({ loop: true, clean: true });
      expect(recipe.shots).toHaveLength(8);
      expect(filmCard(recipe.id, story.sha256)?.recipe.showText).toBe(true);
      expect(filmCard(recipe.id, clean.sha256)?.recipe.showText).toBe(false);
      expect(previous).toEqual(previewFilms(recipe.id));
      expect(new Set(clips.map(({ sha256 }) => sha256)).size).toBe(clips.length);
    }
  });

  it.each([2, 3, 4])('meets the next pass with one gutter in all %i columns', (columns) => {
    const gap = 13;
    const result = arrange(wall, { columns, gap, width: 301 * columns }, true);
    for (let i = 0; i < columns; i++) {
      const lane = result.slots.filter((slot) => slot.column === i);
      let y = 0,
        maxError = 0;
      for (const slot of lane) {
        maxError = Math.max(maxError, Math.abs(slot.top - y));
        y = slot.top + slot.height + gap;
      }
      expect(maxError).toBeLessThan(0.01);
      expect(y).toBeCloseTo(result.height);
    }
  });
});
