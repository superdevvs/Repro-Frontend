import { describe, expect, it } from 'vitest';
import { moveFor } from './stillCamera';
import { totalDuration } from './timeline';
import type { VideoEffectPreset } from './types';
import { planVideoStyle, type VideoStylePhoto } from './videoStylePlanner';
import { findVideoStyle, VIDEO_STYLES } from './videoStyles';

const style = (slug: string) => findVideoStyle(slug)!;
const photo = (mediaId: string, props: Partial<VideoStylePhoto> = {}): VideoStylePhoto => ({ mediaId, scene: 'unknown', ...props });
const front = photo('front', { scene: 'exterior', room: 'front exterior', isFront: true });
const living = photo('living', { scene: 'interior', room: 'living room' });
const kitchen = photo('kitchen', { scene: 'interior', room: 'kitchen' });
const bedroom = photo('bedroom', { scene: 'interior', room: 'primary bedroom' });
const patio = photo('patio', { scene: 'exterior', room: 'patio' });

describe('video style catalogue', () => {
  it('contains 28 distinct styles and produces bounded, editable photo plans by default', () => {
    expect(VIDEO_STYLES).toHaveLength(28);
    expect(new Set(VIDEO_STYLES.map((item) => item.slug)).size).toBe(28);
    const photos = [kitchen, patio, living, front, bedroom];
    for (const item of VIDEO_STYLES) {
      const plan = planVideoStyle(item, photos);
      const { timeline } = plan;
      const [variant] = timeline.variants;
      expect(timeline).toMatchObject({ version: 2, format: item.format, branding: 'unbranded' });
      expect(variant.name).toBe(item.name);
      expect(variant.clips.every((clip) => photos.some((source) => source.mediaId === clip.mediaId))).toBe(true);
      expect(variant.clips.every((clip) => clip.duration >= 1.5 && clip.duration <= 15 && !clip.effect && !clip.linkedToNext)).toBe(true);
      expect(variant.transitions.map((transition) => transition.afterClipId)).toEqual(variant.clips.slice(0, -1).map((clip) => clip.id));
      if (variant.clips.length) expect(totalDuration(variant)).toBeGreaterThanOrEqual(5);
      expect(variant.audio).toBeNull();
      expect(variant.text.every((item) => item.start >= 0 && item.start + item.duration <= totalDuration(variant) + 0.001)).toBe(true);
    }
  });

  it('orders a listing tour by its shot roles and reports missing photos for an empty selection', () => {
    const plan = planVideoStyle(style('clean-listing-tour'), [kitchen, patio, living, front]);
    expect(plan.timeline.variants[0].clips.map((clip) => clip.mediaId)).toEqual(['front', 'living', 'kitchen', 'patio']);
    expect(plan.missingInputs).toEqual([]);
    expect(planVideoStyle(style('clean-listing-tour'), []).missingInputs).toEqual(['Select at least 4 photos for this style']);
  });

  it('keeps the actual condo view last and reports missing required source inputs', () => {
    const view = photo('window-view', { scene: 'interior', tags: ['view'] });
    const plan = planVideoStyle(style('condo-and-view'), [photo('hall', { scene: 'interior' }), kitchen, patio, living, front, view]);
    expect(plan.timeline.variants[0].clips.at(-1)?.mediaId).toBe(view.mediaId);
    expect(plan.missingInputs).toEqual([]);
    expect(planVideoStyle(style('floor-plan-tour'), [front, living, kitchen, bedroom]).missingInputs).toContain('Tag a floor plan');
  });

  it('keeps verified unit labels together and skips unlabelled interiors', () => {
    const plan = planVideoStyle(style('multi-unit-showcase'), [
      { ...kitchen, unit: 'Unit 10' }, { ...living, unit: 'Unit 2' }, { ...bedroom, unit: 'unit 2' }, front,
      photo('unlabelled', { scene: 'interior' }),
    ]);
    const [variant] = plan.timeline.variants;
    expect(variant.clips.map((clip) => clip.mediaId)).toEqual(['front', 'living', 'bedroom', 'kitchen']);
    expect(variant.text.map(({ content }) => content)).toEqual(['Unit 2', 'Unit 10']);
    expect(plan.missingInputs).toEqual([]);
  });

  it('sorts dated construction photos within stages and never inserts guessed dates', () => {
    const progress = [
      photo('done', { tags: ['completed'], capturedAt: '2026-04-07' }),
      photo('late-progress', { tags: ['in-progress'], capturedAt: '2026-03-06' }),
      photo('before', { tags: ['before'], capturedAt: '2026-01-02' }),
      photo('early-progress', { tags: ['in-progress'], capturedAt: '2026-02-03' }),
    ];
    const plan = planVideoStyle(style('construction-progress'), [front, ...progress]);
    const [variant] = plan.timeline.variants;
    expect(variant.clips.map((clip) => clip.mediaId)).toEqual(['before', 'early-progress', 'late-progress', 'done']);
    expect(variant.text.map((item) => item.content)).toEqual([
      'Before\nJan 2, 2026', 'In progress\nFeb 3, 2026', 'In progress\nMar 6, 2026', 'Completed\nApr 7, 2026',
    ]);
    expect(plan.missingInputs).toEqual([]);
    const missing = planVideoStyle(style('construction-progress'), [{ ...progress[0], capturedAt: '2026-02-30' }, ...progress.slice(1)]);
    expect(missing.missingInputs).toContain('Enter a capture date for each progress photo');
    expect(missing.timeline.variants[0].text.at(-1)?.content).toBe('Completed');
    expect(planVideoStyle(style('construction-progress'), [{ ...progress[0], capturedAt: '2026-02-01' }, ...progress.slice(1)]).missingInputs)
      .toContain('Check that the capture dates follow the construction stages');
  });

  it('uses explicit campaign facts and reports when they are missing', () => {
    const photos = [living, kitchen, front, patio];
    const empty = planVideoStyle(style('open-house-invite'), photos);
    expect(empty.missingInputs).toEqual(['Property address', 'Open house date and time']);
    expect(empty.timeline.variants[0].text).toEqual([]);
    const specified = planVideoStyle(style('open-house-invite'), photos, {
      fields: { address: '42 Oak Lane', openHouse: 'Sunday, 1–3 PM', callToAction: 'RSVP with the listing team' },
    });
    expect(specified.missingInputs).toEqual([]);
    expect(specified.timeline.variants[0].text.map((item) => item.content)).toEqual([
      'Open House\n42 Oak Lane\nSunday, 1–3 PM', 'Sunday, 1–3 PM\nRSVP with the listing team',
    ]);
  });

  it('sets a soundtrack and snaps cuts when BPM is present', () => {
    const plan = planVideoStyle(style('beat-cut-reel'), [living, kitchen, front, patio], {
      soundtrack: { trackId: 'test-track', bpm: 120 },
    });
    const [variant] = plan.timeline.variants;
    expect(variant.clips.map((clip) => clip.duration)).toEqual([4, 4, 4, 4]);
    expect(variant.audio).toMatchObject({ trackId: 'test-track', beatSync: true });
    expect(plan.missingInputs).toEqual([]);
    const quiet = planVideoStyle(style('sound-off-story'), [living, kitchen, front, patio], { soundtrack: { trackId: 'test-track', bpm: 120 } });
    expect(quiet.timeline.variants[0].audio).toBeNull();
  });

  it('fits a supplied narration to the timeline and only adds timed captions with a recording', () => {
    const photos = [living, kitchen, front, patio];
    const options = {
      narration: {
        uploadId: 'recorded-audio',
        durationSeconds: 16,
        captions: [{ start: 6, content: 'The kitchen is next' }, { start: 1, content: 'Welcome to the property' }],
      },
    };
    const plan = planVideoStyle(style('agent-narrated-tour'), photos, options);
    const [variant] = plan.timeline.variants;
    expect(plan.missingInputs).toEqual([]);
    expect(totalDuration(variant)).toBe(16);
    expect(planVideoStyle(style('agent-narrated-tour'), photos, { narration: { ...options.narration, captions: [{ start: 20, content: 'Outside audio' }] } }).missingInputs)
      .toContain('Space narration cues at least half a second apart and keep them inside the recording');
    expect(variant.audio).toMatchObject({ uploadId: 'recorded-audio', trackId: null, beatSync: false, volume: 1, loop: false });
    expect(variant.text).toMatchObject([
      { start: 1, duration: 5, content: 'Welcome to the property' }, { start: 6, duration: 5, content: 'The kitchen is next' },
    ]);
    expect(planVideoStyle(style('agent-narrated-tour'), photos, { narration: { ...options.narration, uploadId: '' } }).timeline.variants[0].text).toEqual([]);
    expect(planVideoStyle(style('agent-narrated-tour'), photos, { narration: { ...options.narration, durationSeconds: 75 } }).missingInputs)
      .toContain('Choose more photos or shorten the narration to 60 seconds');
  });

  it('uses a locator only for a supplied plan and valid confirmed coordinates', () => {
    const floorPlan = photo('plan', { tags: ['floor-plan'] });
    const locator: VideoEffectPreset = {
      slug: 'floor-plan-locator', name: 'Floor-Plan Locator', description: '', category: 'motion',
      sceneTypes: ['any'], renderMode: 'render', blocksLinking: false, hasSample: true,
      input: { referenceCount: 1, anchor: 'required' },
    };
    const mapped = { ...living, floorPlan: { mediaId: 'plan', anchor: { x: 0.6, y: 0.4 }, label: 'East living room' } };
    const photos = [front, mapped, kitchen, bedroom, floorPlan];
    const result = planVideoStyle(style('floor-plan-tour'), photos, { effects: [locator] });
    const [variant] = result.timeline.variants;
    expect(result.missingInputs).toEqual([]);
    expect(variant.clips.find((clip) => clip.mediaId === 'living')?.effect).toEqual({
      preset: 'floor-plan-locator', referenceMediaIds: ['plan'], anchor: { x: 0.6, y: 0.4 },
    });
    expect(variant.text.map((item) => item.content)).toContain('East living room');
    expect(variant.clips.filter((clip) => clip.effect)).toHaveLength(1);
    expect(planVideoStyle(style('floor-plan-tour'), photos).missingInputs).toContain('Floor-Plan Locator is unavailable for the mapped photos');
    const outside = { ...mapped, floorPlan: { ...mapped.floorPlan, anchor: { x: 1.5, y: 0.4 } } };
    expect(planVideoStyle(style('floor-plan-tour'), [front, outside, kitchen, bedroom, floorPlan], { effects: [locator] }).missingInputs)
      .toContain('Choose a tagged floor plan and valid coordinates for every mapped photo');
  });

  it.each([3, 4])('matches the opening and closing crop geometries for a %i-photo loop', (count) => {
    const photos = [front, living, kitchen, bedroom].slice(0, count);
    const [variant] = planVideoStyle(style('seamless-loop'), photos).timeline.variants;
    const first = variant.clips[0];
    const last = variant.clips.at(-1)!;
    const closing = moveFor(variant.clips.length - 1);
    expect(first.mediaId).toBe(last.mediaId);
    expect(last.crop).toBeNull();
    expect(1 / first.crop!.width).toBeCloseTo(closing.scale[1], 8);
    expect(-first.crop!.x / first.crop!.width).toBeCloseTo((1 - closing.scale[1]) / 2 + closing.x[1] / 100, 8);
    expect(-first.crop!.y / first.crop!.height).toBeCloseTo((1 - closing.scale[1]) / 2 + closing.y[1] / 100, 8);
  });

  it('sets the distinct finishing looks only on the matching style', () => {
    const photos = [front, living, kitchen, bedroom];
    expect(planVideoStyle(style('bright-and-airy'), photos).timeline.variants[0]).toMatchObject({ look: 'bright-airy' });
    expect(planVideoStyle(style('luxury-editorial'), photos).timeline.variants[0]).toMatchObject({ look: 'luxury-editorial' });
    expect(planVideoStyle(style('clean-listing-tour'), photos).timeline.variants[0]).not.toHaveProperty('look');
  });

  it('uses at most one explicitly requested effect on a compatible opening image', () => {
    const heroEffect: VideoEffectPreset = {
      slug: 'sky-lift-reveal', name: 'Sky Lift Reveal', category: 'exterior_vfx', description: '', sceneTypes: ['exterior'],
      blocksLinking: true, hasSample: true,
    };
    const featuredKitchen = { ...kitchen, tags: ['feature'] as const };
    const plan = planVideoStyle(style('motion-hero'), [living, featuredKitchen, front, patio], { heroEffect });
    const [variant] = plan.timeline.variants;
    expect(variant.clips[0]).toMatchObject({ mediaId: 'front', effect: { preset: heroEffect.slug } });
    expect(variant.clips.filter((clip) => clip.effect)).toHaveLength(1);
    expect(variant.clips[0].duration).toBeLessThanOrEqual(5);
    expect(planVideoStyle(style('motion-hero'), [living, featuredKitchen, bedroom], { heroEffect }).missingInputs)
      .toContain('Select a photo that suits Sky Lift Reveal');
  });
});
