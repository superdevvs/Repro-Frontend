// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ReelShowcase } from './ReelShowcase';
import * as media from './reelShowcaseMedia';
import { duration, startAt } from './reelModel';
import { verticalById } from './verticals';
import { studioVideoService } from '@/features/studio-video/studioVideoService';
import { MemoryRouter } from 'react-router-dom';

vi.mock('@/services/api', () => ({ apiClient: {} }));
vi.mock('./useReelAvailability', () => ({
  useReelAvailability: (enabled: boolean) => ({ canGenerate: enabled, checking: false }),
}));

vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: { role: 'client' } }) }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it.each([1003, 1014, 1015, 1016, 1047])('uses the reviewed story and local artwork for %i', (id) => {
  vi.spyOn(media, 'approvedShowcase').mockReturnValue(undefined);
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
  vi.spyOn(media, 'approvedShowcase').mockReturnValue(undefined);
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
  vi.spyOn(media, 'approvedShowcase').mockReturnValue(undefined);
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

it('requests a released demo with authorization and falls back to the matching story on failure', async () => {
  const request = vi.spyOn(studioVideoService, 'reelPreview').mockResolvedValue(new Blob(['film']));
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:demo', revokeObjectURL: vi.fn() });
  render(<ReelShowcase card={verticalById.get(1015)!} onClose={vi.fn()} onUse={vi.fn()} />);
  const video = (await screen.findByLabelText(
    verticalById.get(1015)!.recipe.name + ' demo',
  )) as HTMLVideoElement;
  expect(request).toHaveBeenCalledWith(
    1015,
    expect.stringMatching(/^[a-f0-9]{64}$/),
    expect.any(AbortSignal),
  );
  expect(video.getAttribute('src')).toBe('blob:demo');
  expect(video.controls).toBe(true);
  expect(video.autoplay).toBe(false);
  fireEvent.error(video);
  expect(screen.getByText('AI demo home · Storyboard')).toBeTruthy();
  expect(screen.getByRole('status')).toBeTruthy();
});

it('switches both the protected preview and editable plan between Gus tours', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2027-01-01T00:00:00-05:00'));
  const request = vi.spyOn(studioVideoService, 'reelPreview').mockResolvedValue(new Blob(['film']));
  const make = vi.fn().mockReturnValueOnce('blob:palm').mockReturnValueOnce('blob:citrus');
  const revoke = vi.fn();
  vi.stubGlobal('URL', { createObjectURL: make, revokeObjectURL: revoke });
  const { unmount } = render(
    <MemoryRouter>
      <ReelShowcase
        card={verticalById.get(1005)!}
        route="/marketing-studio/reel?template=1005"
        onClose={vi.fn()}
        onUse={vi.fn()}
      />
    </MemoryRouter>,
  );
  const src = () => document.querySelector('video')?.getAttribute('src');
  await waitFor(() => expect(src()).toBe('blob:palm'));
  expect(screen.getAllByText(/Gus has 30 seconds to sell/).length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole('button', { name: 'Citrus Villa' }));
  await waitFor(() => expect(src()).toBe('blob:citrus'));
  expect(revoke).toHaveBeenCalledWith('blob:palm');
  expect(screen.getAllByText(/nap spots/).length).toBeGreaterThan(0);
  const hash = media.approvedShowcase(1005, 1).sha256;
  expect(request).toHaveBeenLastCalledWith(1005, hash, expect.any(AbortSignal));
  expect(screen.getByRole('link', { name: 'Remix' }).getAttribute('href')).toContain(
    '&film=' + hash + '&start=generate',
  );
  unmount();
  expect(revoke).toHaveBeenCalledWith('blob:citrus');
});
