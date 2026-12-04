import { describe, expect, it } from 'vitest';
import { addText, addVariant, configFields, newTimeline, pruneTimeline, removeVariant, setAudio, updateText } from './editorOps';
import { addClips, emptyVariant, setLinked, setTransition } from './timeline';

describe('editor operations', () => {
  it('starts a new project with every photo in a sequence', () => {
    const t = newTimeline(['a', 'b', 'c']);
    expect(t.version).toBe(2);
    expect(t.variants).toHaveLength(1);
    expect(t.variants[0].clips.map((c) => c.mediaId)).toEqual(['a', 'b', 'c', 'a']);
    expect(newTimeline([]).variants[0].clips).toEqual([]);
  });

  it('prunes clips whose photo was removed, with their links and transitions', () => {
    let v = addClips(emptyVariant('Video 1'), ['a', 'b', 'c']);
    v = setLinked(v, v.clips[0].id, true, []).variant;
    v = setTransition(v, v.clips[1].id, 'dissolve');
    const pruned = pruneTimeline({ version: 2, format: 'landscape', branding: 'unbranded', resolution: '1080p', variants: [v] }, ['a', 'c']).variants[0];
    expect(pruned.clips.map((c) => c.mediaId)).toEqual(['a', 'c']);
    expect(pruned.clips[0].linkedToNext).toBe(false);
    expect(pruned.transitions).toEqual([]);
  });

  it('adds independent variant copies up to three and renumbers on removal', () => {
    let t = newTimeline(['a', 'b']);
    const first = addVariant(t, 0);
    t = first.timeline;
    expect(first.index).toBe(1);
    expect(t.variants[1].clips[0].id).not.toBe(t.variants[0].clips[0].id);
    t = addVariant(t, 0).timeline;
    expect(addVariant(t, 0).timeline.variants).toHaveLength(3);
    t = removeVariant(t, 0);
    expect(t.variants.map((v) => v.name)).toEqual(['Video 1', 'Video 2']);
  });

  it('keeps text inside the video', () => {
    let v = addClips(emptyVariant('Video 1'), ['a', 'b']); // 5 s
    const added = addText(v, 4.8, 'kinetic-rise', 'Hello');
    v = added.variant;
    expect(v.text[0]).toMatchObject({ start: 4.2, duration: 0.8 });
    v = updateText(v, added.id!, { start: -2, duration: 99, content: 'x'.repeat(200) });
    expect(v.text[0]).toMatchObject({ start: 0, duration: 5 });
    expect(v.text[0].content).toHaveLength(120);
  });

  it('fills audio defaults and maps format to workspace ratio', () => {
    const v = setAudio(emptyVariant('Video 1'), { trackId: 'calm' });
    expect(v.audio).toMatchObject({ trackId: 'calm', volume: 0.8, beatSync: true });
    const t = newTimeline(['a', 'b']);
    expect(configFields({ ...t, format: 'portrait' })).toEqual({ ratio: '9:16', duration: 8 });
  });
});
