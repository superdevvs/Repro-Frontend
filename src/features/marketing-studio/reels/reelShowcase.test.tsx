// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ReelShowcase } from './ReelShowcase';
import * as media from './reelShowcaseMedia';
import { duration, startAt } from './reelModel';
import { verticalById } from './verticals';

vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: { role: 'client' } }) }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it.each([1003, 1014, 1015, 1016, 1047])('uses the reviewed story and local artwork for %i', (id) => {
  const card = verticalById.get(id)!;
  expect(duration(card.recipe)).toBe(30);
  expect(card.recipe.shots).toHaveLength(8);
  expect(media.showcaseTitle(id)).toBe(card.recipe.name);
  expect(media.showcasePoster(id)).toBe(media.storyboardFrame(id, 0));
  render(<ReelShowcase card={card} onClose={vi.fn()} onUse={vi.fn()} />);
  expect(screen.getByRole('dialog', { name: card.recipe.name })).toBeTruthy();
  expect(screen.getByText('AI demo home · Storyboard')).toBeTruthy();
  expect(document.querySelector('video')).toBeNull();
  for (const [i, shot] of card.recipe.shots.entries()) {
    expect(shot.fx).toBe('cut');
    expect(shot.sec).toBeLessThanOrEqual(5);
    const value = startAt(card.recipe, i) + 0.5;
    fireEvent.change(screen.getByRole('slider'), { target: { value } });
    expect(document.querySelector('.rs-caption')?.textContent).toContain(shot.line);
    const frame = media.storyboardFrame(id, i)!;
    expect(document.querySelector('.rs-frame img')?.getAttribute('src')).toBe(frame);
    expect(frame).toMatch(/^\/studio-video\/reel-showcase\/[a-z-]+\.webp$/);
    expect(readFileSync(join('public', frame)).toString('ascii', 8, 12)).toBe('WEBP');
  }
});

it('advances through the actual shot timings, pauses and stops at the last frame', () => {
  vi.useFakeTimers();
  render(<ReelShowcase card={verticalById.get(1003)!} onClose={vi.fn()} onUse={vi.fn()} />);
  const play = () => fireEvent.click(screen.getByRole('button', { name: 'Play sample preview' }));
  const advance = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  const image = () => document.querySelector('.rs-frame img')?.getAttribute('src');
  play();
  advance(6100);
  expect(image()).toBe(media.storyboardFrame(1003, 2));
  fireEvent.click(screen.getByRole('button', { name: 'Pause preview' }));
  advance(5000);
  expect(image()).toBe(media.storyboardFrame(1003, 2));
  play();
  advance(24000);
  expect(image()).toBe(media.storyboardFrame(1003, 7));
  expect((screen.getByRole('slider') as HTMLInputElement).value).toBe('30');
  expect(screen.getByRole('button', { name: 'Play sample preview' })).toBeTruthy();
});

it('pauses on seek, restarts at the end, and delegates use and escape', () => {
  const use = vi.fn();
  const close = vi.fn();
  render(<ReelShowcase card={verticalById.get(1003)!} onClose={close} onUse={use} />);
  const slider = screen.getByRole('slider') as HTMLInputElement;
  fireEvent.click(screen.getByRole('button', { name: 'Play sample preview' }));
  expect(screen.getByRole('button', { name: 'Pause preview' })).toBeTruthy();
  fireEvent.change(slider, { target: { value: 30 } });
  fireEvent.click(screen.getByRole('button', { name: 'Play sample preview' }));
  expect(slider.value).toBe('0');
  fireEvent.click(screen.getByRole('button', { name: 'Use this template' }));
  expect(use).toHaveBeenCalledOnce();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(close).toHaveBeenCalledOnce();
});

it('uses an explicitly released video and falls back to the matching story on failure', () => {
  vi.spyOn(media, 'approvedShowcase').mockReturnValue({ video: '/approved.mp4', poster: '/approved.webp' });
  render(<ReelShowcase card={verticalById.get(1015)!} onClose={vi.fn()} onUse={vi.fn()} />);
  const video = document.querySelector('video')!;
  expect(video.getAttribute('src')).toBe('/approved.mp4');
  expect(video.controls).toBe(true);
  expect(video.autoplay).toBe(false);
  fireEvent.error(video);
  expect(screen.getByText('AI demo home · Storyboard')).toBeTruthy();
  expect(screen.getByRole('status')).toBeTruthy();
});
