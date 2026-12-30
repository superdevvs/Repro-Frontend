import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { beatTour } from './verticals';
import { recipes } from './recipes';
import { asTemplate, fillSamples, validRecipe, type Recipe, type Source } from './reelModel';
import { analyse, beatAt, rememberBeat } from './beatMusic';
import { generateBars } from './neuralScore';
import { ReelControls } from './ReelControls';

const base = beatTour.recipe;
function controls(r: Recipe) {
  const patch = vi.fn();
  return { patch, ...render(<ReelControls r={r} index={0} urls={{}} tab="Music"
    move={vi.fn()} replace={vi.fn()} patch={patch} patchShot={vi.fn()} pause={vi.fn()} />) };
}

describe('Beat tour', () => {
  it('keeps the half-second cuts intact when aligning to the original score', () => {
    const music = controls(base);
    fireEvent.click(screen.getByText('Align cuts to beat'));
    expect(music.patch).toHaveBeenCalledWith({ shots: base.shots });
    music.unmount();
    const props = {
      index: 2, urls: {}, tab: 'Shots', move: vi.fn(), replace: vi.fn(),
      patch: vi.fn(), patchShot: vi.fn(), pause: vi.fn(),
    };
    const shots = render(<ReelControls r={base} {...props} />);
    const length = screen.getByLabelText('Shot length') as HTMLInputElement;
    expect(length.min).toBe('0.5');
    expect(length.value).toBe('0.5');
    shots.rerender(<ReelControls r={recipes[0]} {...props} />);
    expect(length.min).toBe('1');
    shots.unmount();
  });

  it('offers the new track library and AI composer only to the music preset', () => {
    const other = controls(recipes[0]);
    expect(screen.queryByLabelText('Soundtrack')).toBeNull();
    expect(screen.queryByText('Generate AI music')).toBeNull();
    other.unmount();
    const { patch } = controls(base);
    fireEvent.change(screen.getByLabelText('Soundtrack'), { target: { value: 'lofi' } });
    expect(patch).toHaveBeenCalledWith({ beat: { kind: 'studio' }, sound: 'lofi', bpm: 96 });
    fireEvent.click(screen.getByText('Generate AI music'));
    expect(patch).toHaveBeenCalledWith(expect.objectContaining({
      beat: { kind: 'neural', seed: expect.any(Number) },
    }));
  });

  it('restores a generated score exactly and strips private media from personal templates', () => {
    const r: Recipe = { ...base, beat: { kind: 'neural', seed: 714 } };
    const source: Source = { id: '1', name: 'entry.jpg', kind: 'social', duration: 5 };
    const photoTour = fillSamples(r, [source], new Set(['1']));
    expect(validRecipe(photoTour)).toBe(true);
    expect(photoTour.shots.every(s => s.photo && s.trim === 0 && s.clipVolume === 0)).toBe(true);
    const template = asTemplate(photoTour, 'My music');
    expect(validRecipe(template)).toBe(true);
    expect(template.beat).toEqual(r.beat);
    expect(template.shots.some(s => s.source || s.photo)).toBe(false);
    expect(validRecipe({ ...recipes[0], beat: r.beat })).toBe(false);
    expect(validRecipe({ ...r, beat: { kind: 'neural', seed: -1 } })).toBe(false);
    const notes = generateBars('pulse', 714);
    expect(notes).toEqual(generateBars('pulse', 714));
    expect(notes).not.toEqual(generateBars('pulse', 715));
    for (const style of ['lofi', 'cinema', 'pulse']) {
      const tones = generateBars(style, 714).flatMap(b => [...b.chord, ...b.top]);
      expect(tones.every(n => Number.isInteger(n) && n > 20 && n < 100)).toBe(true);
    }
  });

  it('follows actual signal attacks even away from the BPM grid and resets when silent', () => {
    const pcm = new Float32Array(24000);
    for (let i = 4800; i < 6000; i++) pcm[i] = 0.6 * Math.sin(2 * Math.PI * 90 * i / 24000);
    const audio = {
      duration: 1, numberOfChannels: 1, sampleRate: 24000, getChannelData: () => pcm,
    } as unknown as AudioBuffer;
    const analysed = analyse(audio);
    expect(analysed.frames[0].energy).toBe(0);
    rememberBeat(base, audio);
    expect(beatAt(base, 0.21).attack).toBeGreaterThan(0.6);
    expect(beatAt(base, 0.21).bass).toBeGreaterThan(beatAt(base, 0.8).bass);
    expect(beatAt({ ...base, volume: 0 }, 0.21).attack).toBe(0);
    expect(beatAt({ ...base, sound: 'off' }, 0.21).energy).toBe(0);
    expect(beatAt(recipes[0], 0.21).attack).toBe(0);
  });
});
