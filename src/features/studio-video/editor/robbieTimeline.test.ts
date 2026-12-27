import { describe, expect, it } from 'vitest';
import { addText, setAudio, addVariant, configFields } from '../editorOps';
import { addClips, emptyVariant } from '../timeline';
import type { VideoCatalog, VideoTimeline } from '../types';
import { editTimeline } from './robbieTimeline';

function fixture(): VideoTimeline {
  const source = addClips(emptyVariant('Home'), ['a', 'b', 'c']);
  const caption = addText(source, 2.5, 'lower-third', 'Kitchen', 'bottom').variant;
  const variant = setAudio(caption, { trackId: 'existing' });
  return { version: 2, format: 'portrait', branding: 'both', resolution: '1080p', variants: [variant] };
}

function edited(timeline: VideoTimeline, text: string, index = 1, variant = 0) {
  const result = editTimeline(timeline, variant, index, text, null);
  if (!result) throw Error('Unsupported request');
  if ('error' in result) throw Error(result.error);
  return result;
}

describe('Listing Studio Robbie timeline edits', () => {
  it('updates the active version without touching other footage or history', () => {
    const t = addVariant(fixture(), 0).timeline;
    const before = structuredClone(t);
    const { timeline, index } = edited(t, 'Change the caption to Welcome home!', 1, 1);
    expect(index).toBe(1);
    expect(t).toEqual(before);
    expect(timeline.variants[0]).toBe(t.variants[0]);
    expect(timeline.variants[1].text).toEqual([{ ...t.variants[1].text[0], content: 'Welcome home!' }]);
    expect(timeline.variants[1].clips).toBe(t.variants[1].clips);
  });

  it('adds a caption on the requested clip, preserving title cards, punctuation and timing', () => {
    const t = fixture();
    t.variants[0] = addText(t.variants[0], 0, 'listing-intro', 'Title').variant;
    t.variants[0].clips[0].duration = 1.5;
    const { timeline, index } = edited(t, 'Change the caption for scene 1 to “Welcome, Anna!”');
    expect(index).toBe(0);
    expect(timeline.variants[0].text).toContainEqual(
      expect.objectContaining({ start: 0, duration: 1.5, content: 'Welcome, Anna!' }),
    );
    const moved = edited(timeline, 'Move captions to the top');
    expect(moved.timeline.variants[0].text.map((item) => item.position)).toEqual(['bottom', 'top', 'top']);
    const serif = edited(moved.timeline, 'Use a serif font');
    expect(serif.timeline.variants[0].text[0].style).toBe('listing-intro');
    expect(serif.timeline.variants[0].text[1].style).toBe('serif-fade');
  });

  it('combines fade transitions with linked clips without changing the link, source, or motion', () => {
    const t = fixture();
    const first = t.variants[0].clips[0];
    first.linkedToNext = true;
    first.effect = { prompt: 'Track left' };
    const { timeline } = edited(t, 'Use fade transitions');
    expect(timeline.variants[0].clips[0]).toEqual(first);
    expect(timeline.variants[0].transitions).toEqual([
      { afterClipId: t.variants[0].clips[1].id, type: 'dissolve', duration: 0.6 },
    ]);
    expect(editTimeline(t, 0, 1, 'Move scene 2 to the start', null)).toHaveProperty('error');
  });

  it('moves text with its scene when moving and retiming clips', () => {
    const t = fixture();
    const longer = edited(t, 'Make this scene 4 seconds', 0);
    expect(longer.timeline.variants[0].clips[0].duration).toBe(4);
    expect(longer.timeline.variants[0].text[0].start).toBe(4);
    const { timeline, index } = edited(longer.timeline, 'Move scene 2 to the start');
    expect(index).toBe(0);
    expect(timeline.variants[0].clips.map((c) => c.mediaId)).toEqual(['b', 'a', 'c']);
    expect(timeline.variants[0].text[0]).toMatchObject({ content: 'Kitchen', start: 0 });
    expect(editTimeline(t, 0, 1, 'Make this scene 2 seconds', null)).toHaveProperty('error');
  });

  it('preserves the source when muting and only changes the format on a ratio request', () => {
    const t = fixture();
    const muted = edited(t, 'Mute the music').timeline;
    expect(muted.variants[0].audio).toEqual({ ...t.variants[0].audio, volume: 0 });
    const quiet = edited(muted, 'Set music volume to 30%').timeline;
    expect(quiet.variants[0].audio.volume).toEqual(0.3);
    const landscape = edited(quiet, 'Switch to landscape').timeline;
    expect(landscape.variants).toBe(quiet.variants);
    expect(configFields(landscape).ratio).toBe('16:9');
    expect(edited(landscape, 'Switch to portrait').timeline).toEqual(quiet);
  });

  it('rejects incomplete references before modifying a timeline', () => {
    const t = fixture();
    t.variants[0].transitions = [{ afterClipId: 'missing', type: 'cut', duration: 0 }];
    expect(editTimeline(t, 0, 0, 'Use fade transitions', null)).toHaveProperty('error');
    t.variants[0].transitions = [];
    t.variants[0].text[0].start = 8;
    expect(editTimeline(t, 0, 0, 'Make this scene 4 seconds', null)).toHaveProperty('error');
  });

  it('respects the catalog and refuses unsafe or unsupported operations', () => {
    const t = fixture();
    const catalog = {
      formats: ['portrait'],
      transitions: ['cut'],
      limits: { text_chars: 8 },
    } as VideoCatalog;
    for (const prompt of [
      'Change the caption to Long title',
      'Use fade transitions',
      'Switch to landscape',
      'Make this scene 25s',
      'Move scene 99 to the end',
      'Set music volume to 999%',
    ])
      expect(editTimeline(t, 0, 1, prompt, catalog)).toHaveProperty('error');
    for (const prompt of [
      'Make it pop',
      'Do not mute the music',
      'Generate and publish',
      'Switch to landscape and mute the music',
    ])
      expect(editTimeline(t, 0, 1, prompt, null)).toBeUndefined();
    expect(editTimeline(t, 9, 1, 'Mute the music', null)).toHaveProperty('error');
    expect(editTimeline(t, 0, -1, 'Mute the music', null)).toHaveProperty('error');
    const empty = { ...t, variants: [emptyVariant('Empty')] };
    expect(editTimeline(empty, 0, 0, 'Switch to portrait', null)).toHaveProperty('error');
    t.continuousReel = { templateId: 1001, title: 'Tour', beats: [] };
    expect(editTimeline(t, 0, 1, 'Mute the music', null)).toHaveProperty('error');
  });
});
