import { describe, expect, it } from 'vitest';
import { directShot, directTour, retarget, type FrameNote } from './propertyDirector';
import { beatTour } from './verticals';
import { hasBrettBreak } from './beatMusic';
import { asTemplate, duration, validRecipe, type Source } from './reelModel';

const base = beatTour.recipe;
const photos: Source[] = Array.from({length: 19}, (_, i) => ({
  id: String(i), kind: 'social', name: 'Image-' + i + '.jpg', duration: 5,
}));
const ids = new Set(photos.map(s => s.id));
const note: FrameNote = {
  focus: { x: 0.51, y: 0.56, w: 0.32, h: 0.4, label: 'chair' }, labels: ['chair'], quality: 0.82,
};

describe('property-specific Beat tour direction', () => {
  it('limits the original break to Brett Manor and retires it on replacement or retargeting', () => {
    const enabled = (r: typeof base) => r.shots.filter(s => hasBrettBreak(r, s));
    const original = base.shots[8];
    expect(validRecipe(base)).toBe(true);
    expect(enabled(base)).toEqual([original]);
    expect(enabled({ ...base, id: 42 })).toHaveLength(0);
    expect(enabled(asTemplate(base, 'New listing'))).toHaveLength(0);
    expect(enabled({ ...base, shots: [{ ...base.shots[0], source: photos[0] }, ...base.shots.slice(1)] })).toHaveLength(0);
    expect(enabled(directTour(base, photos, ids, new Map([['4', note]])))).toHaveLength(0);
    const traced = retarget(original, { focus: { ...original.focus, label: 'Chair' } }, false);
    expect(traced.focus.brettBreak).toBeUndefined();
    const generated = base.shots.map(s => ({ ...s, source: photos[0] }));
    expect(enabled({ ...base, shots: generated })).toHaveLength(0);
    const mixed = base.shots.map((s, i) => i === 8 ? { ...s, source: photos[0], demoStill: undefined } : s);
    expect(validRecipe({ ...base, shots: mixed })).toBe(false);
  });
  it('keeps the cut timings and highlights the strongest real subject without copying demo props', () => {
    const tour = directTour(base, photos, ids, new Map([['4', note]]));
    expect(validRecipe(tour)).toBe(true);
    expect(duration(tour)).toBe(26);
    expect(tour.shots.map(s => s.sec)).toEqual(base.shots.map(s => s.sec));
    expect(tour.shots[8]).toMatchObject({ source: photos[4], focus: note.focus, room: 'Chair' });
    expect(tour.shots.filter(s => s.focus)).toHaveLength(1);
    expect(tour.shots[0].source).toBe(photos[0]);
    expect(tour.shots[18].source).toBe(photos[18]);
    expect(new Set(tour.shots.map(s => s.source.id))).toEqual(ids);
    expect(JSON.stringify(tour)).not.toMatch(/billiards|pool table|ottoman|library|game on/i);
    const manual = directTour(base, photos, ids, new Map([['4', note]]), false);
    expect(manual.shots.map(s => s.source)).toEqual(photos);
  });
  it('uses a camera move when unsure and changes the edit with the actual footage', () => {
    const tour = directTour(base, photos, ids, new Map([
      ['0', { labels: [], quality: 0, light: 50, center: 0.44 }],
      ['1', { labels: ['oven', 'refrigerator'], quality: 0, light: 190 }],
    ]));
    expect(tour.shots.every(s => !s.focus)).toBe(true);
    expect(tour.shots[0].focalX).toBe(0.44);
    expect(tour.shots[1]).toMatchObject({ room: 'Kitchen', fx: 'flash' });
    expect(directShot({ ...tour.shots[1], line: 'A custom line' }, note).line).toBe('A custom line');
    expect(directShot(tour.shots[1], note).line).toBe('Chair');
  });
  it('rewrites automatic cues on a manual subject change and preserves edited copy', () => {
    const shot = directShot({ ...base.shots[1], photo: true, source: photos[1] }, note);
    const focus = { ...note.focus, label: 'Table' };
    const next = retarget(shot, { focus }, false);
    expect(next.line).toBe('Table');
    expect(next.motion).toContain('table');
    expect(retarget({ ...next, line: 'Welcome' }, { focus: undefined }, false)).toMatchObject({
      line: 'Welcome', focus: undefined, room: 'Property view',
    });
  });
  it('creates close cuts from a small set and removes photo motion on video replacement', () => {
    const tour = directTour(base, photos.slice(0, 3), ids);
    expect(tour.shots[1].zoom).toBeGreaterThan(1);
    expect(tour.shots[1].source).toBe(photos[0]);
    expect(tour.shots.at(-1).source).toBe(photos[2]);
    const video = directTour(base, [{...photos[0], duration: 29, name: 'walkthrough.mp4'}]);
    expect(validRecipe(video)).toBe(true);
    expect(video.shots.some(s => !!s.photo || !!s.focus)).toBe(false);
    expect(video.shots[8].trim).toBe(12);
  });
});
