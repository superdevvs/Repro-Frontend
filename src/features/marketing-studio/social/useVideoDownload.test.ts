// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createDesign, type SocialDesign } from './editorModel';
import { useVideoDownload } from './useVideoDownload';

const movie = new Blob(['verified export'], { type: 'video/mp4' });
const story = () => createDesign('story', ['entry', 'garden'].map((id) => ({
  id, name: id, kind: 'image' as const, url: 'blob:' + id,
})));

function setup(design = story()) {
  const current = vi.fn(() => true);
  const hook = renderHook(
    ({ design, version }: { design: SocialDesign; version?: number }) =>
      useVideoDownload(design, version, current),
    { initialProps: { design, version: 3 } },
  );
  return { ...hook, design, current };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('retains one complete download through review and consumes it only once', () => {
  const { result, rerender, design } = setup();
  result.current.remember(movie);
  rerender({ design, version: 3 });
  expect(result.current.expiry()).toBeGreaterThan(Date.now());
  expect(result.current.take()).toBe(movie);
  expect(result.current.expiry()).toBeUndefined();
  expect(result.current.take()).toBeUndefined();
});

it('never shares a download with another workspace even for the same document', () => {
  const a = setup();
  const b = setup(a.design);
  a.result.current.remember(movie);
  expect(b.result.current.take()).toBeUndefined();
  const take = a.result.current.take;
  a.unmount();
  expect(take()).toBeUndefined();
});

it('discards a download on revision change, pending save or document replacement', () => {
  const { result, rerender, design } = setup();
  result.current.remember(movie);
  rerender({ design, version: 4 });
  expect(result.current.take()).toBeUndefined();
  result.current.remember(movie);
  rerender({ design: { ...design }, version: 4 });
  expect(result.current.take()).toBeUndefined();
  result.current.remember(movie);
  rerender({ design, version: undefined });
  expect(result.current).toBeUndefined();
  rerender({ design, version: 4 });
  expect(result.current.take()).toBeUndefined();
});

it.each([
  ['clip sound', (d: SocialDesign) => { d.muteClips = true; }],
  ['scene order', (d: SocialDesign) => d.scenes.reverse()],
  ['media replacement', (d: SocialDesign) => { d.scenes[0].media.url = 'blob:new'; }],
  ['crop', (d: SocialDesign) => { d.scenes[0].zoom = 2; }],
  ['timing', (d: SocialDesign) => { d.scenes[1].duration++; }],
  ['headlines', (d: SocialDesign) => { d.scenes[0].headline = 'New title'; }],
  ['canvas size', (d: SocialDesign) => { d.width = 720; }],
  ['cover', (d: SocialDesign) => { d.cover = 1; }],
] as const)('rejects in-place changes to %s', (_, change) => {
  const { result, design } = setup();
  result.current.remember(movie);
  change(design);
  expect(result.current.expiry()).toBeUndefined();
  expect(result.current.take()).toBeUndefined();
});

it('drops a completed render or pending handoff if the sign-in changes', () => {
  const { result, current } = setup();
  current.mockReturnValue(false);
  result.current.remember(movie);
  current.mockReturnValue(true);
  expect(result.current.take()).toBeUndefined();
  result.current.remember(movie);
  current.mockReturnValue(false);
  expect(result.current.take()).toBeUndefined();
  current.mockReturnValue(true);
  expect(result.current.take()).toBeUndefined();
});

it('expires after five minutes even if the tab suspended the timer', () => {
  vi.useFakeTimers();
  const { result } = setup();
  result.current.remember(movie);
  vi.setSystemTime(Date.now() + 300_001);
  expect(result.current.take()).toBeUndefined();
  result.current.remember(movie);
  vi.advanceTimersByTime(300_001);
  expect(result.current.take()).toBeUndefined();
});

it('skips stills, missing media, unsaved Robbie edits, covers, empty and large files', () => {
  expect(setup(createDesign('story')).result.current).toBeUndefined();
  expect(setup({ ...story(), pendingEdits: ['unsaved'] }).result.current).toBeUndefined();
  const missing = story();
  missing.scenes[0].media.url = '';
  expect(setup(missing).result.current).toBeUndefined();
  const { result } = setup();
  for (const blob of [
    new Blob(['image'], { type: 'image/jpeg' }),
    new Blob([], { type: 'video/mp4' }),
    { size: 30_000_001, type: 'video/mp4' } as Blob,
  ]) {
    result.current.remember(blob);
    expect(result.current.take()).toBeUndefined();
  }
});
