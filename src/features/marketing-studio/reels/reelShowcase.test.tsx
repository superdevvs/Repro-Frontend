// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ReelShowcase } from './ReelShowcase';
import * as media from './reelShowcaseMedia';
import { duration, startAt } from './reelModel';
import { allVerticalCards, filmCard, previewFilms, templateClips, verticalById } from './verticals';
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

it.each([1003, 1014, 1015, 1016, 1047])('keeps local storyboard artwork as a fallback for %i', (id) => {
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
  const card = verticalById.get(1003)!;
  render(<ReelShowcase card={card} onClose={vi.fn()} onUse={vi.fn()} />);
  const play = () => fireEvent.click(screen.getByRole('button', { name: 'Play sample preview' }));
  const advance = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  const image = () => document.querySelector('.rs-frame img')?.getAttribute('src');
  play();
  advance(Math.ceil(startAt(card.recipe, 2) * 1000) + 100);
  expect(image()).toBe(media.storyboardFrame(1003, 2));
  fireEvent.click(screen.getByRole('button', { name: 'Pause preview' }));
  advance(5000);
  expect(image()).toBe(media.storyboardFrame(1003, 2));
  play();
  advance(duration(card.recipe) * 1000);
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

it('adds only the four reviewed pairs before the existing full previews', () => {
  expect(allVerticalCards).toHaveLength(201);
  const loops = [1003, 1004, 1005, 1009];
  for (const { recipe } of allVerticalCards) {
    const choices = templateClips(recipe.id);
    expect(media.approvedShowcase(recipe.id)).toBe(choices[0]);
    if (loops.includes(recipe.id)) {
      expect(recipe.loop).toBe(true);
      expect(choices[0]).toMatchObject({ loop: true });
      expect(choices[1]).toMatchObject({ loop: true, clean: true });
      expect(choices.slice(2)).toEqual(previewFilms(recipe.id));
      for (const film of choices.slice(2)) expect(filmCard(recipe.id, film.sha256).recipe.loop).toBeFalsy();
    } else {
      expect(recipe.loop).toBeFalsy();
      expect(choices).toEqual(previewFilms(recipe.id));
    }
  }
});

it('plays only the chosen Milo loop, retaining playback across the caption switch', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2027-01-01T00:00:00-05:00'));
  const request = vi.spyOn(studioVideoService, 'reelPreview').mockResolvedValue(new Blob(['movie']));
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  const revoke = vi.fn();
  const urls = ['blob:captioned', 'blob:clean', 'blob:willow'];
  vi.stubGlobal('URL', { createObjectURL: () => urls.shift(), revokeObjectURL: revoke });
  const card = verticalById.get(1003)!;
  const [captioned, clean, willow] = templateClips(1003);
  const route = '/marketing-studio/reel?template=1003';
  const { unmount } = render(
    <MemoryRouter>
      <ReelShowcase card={card} route={route} onClose={vi.fn()} onUse={vi.fn()} />
    </MemoryRouter>,
  );
  const button = (name: string) => screen.getByRole('button', { name });
  const film = async (label: string) => (await screen.findByLabelText(card.recipe.name + label)) as HTMLVideoElement;
  const first = await film(' loop with captions');
  expect(first.loop).toBe(true);
  expect(first.controls).toBe(true);
  expect(first.playsInline).toBe(true);
  expect(first.getAttribute('poster')).toBe(card.cover);
  expect(screen.getByText('30s full loop')).toBeTruthy();
  expect(button('Milo’s first backyard').getAttribute('aria-pressed')).toBe('true');
  expect(document.querySelector('.rs-details blockquote').textContent).toContain(card.recipe.shots[0].line);
  expect(document.querySelector('.rs-brief')?.textContent).not.toContain(card.recipe.shots[0].line);
  expect(Array.from(document.querySelectorAll('.rs-details li')).map((li) => li.lastChild.textContent))
    .toEqual(card.recipe.shots.map((shot) => shot.line));
  expect(screen.getByRole('link', { name: 'Remix' }).getAttribute('href')).toBe(
    route + '&film=' + captioned.sha256 + '&start=generate',
  );
  fireEvent.click(button(captioned.home));
  expect(request).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledWith(1003, captioned.sha256, expect.any(AbortSignal));
  fireEvent.click(button('Watch the loop from 0:23'));
  expect(first.currentTime).toBe(23);
  expect(play).toHaveBeenCalledOnce();
  Object.defineProperties(first, { readyState: { value: 4 }, paused: { value: false } });
  first.muted = true;
  first.volume = 0.4;
  first.currentTime = 25.75;
  fireEvent.click(button('Clean loop'));
  const second = await film(' loop without captions');
  fireEvent.loadedMetadata(second);
  expect(second.currentTime).toBe(25.75);
  expect(second.muted).toBe(true);
  expect(second.volume).toBe(0.4);
  expect(second.loop).toBe(true);
  expect(play).toHaveBeenCalledTimes(2);
  expect(revoke).toHaveBeenCalledWith('blob:captioned');
  expect(screen.getByText('30s clean loop')).toBeTruthy();
  expect(request).toHaveBeenCalledTimes(2);
  expect(request).toHaveBeenLastCalledWith(1003, clean.sha256, expect.any(AbortSignal));
  expect(screen.getByRole('link', { name: 'Open editor' }).getAttribute('href')).toBe(route + '&film=' + clean.sha256);
  fireEvent.click(button(willow.home));
  const full = await film(' demo');
  expect(full.loop).toBe(false);
  expect(screen.queryByText('Watch the loop from 0:23')).toBeNull();
  expect(screen.getByRole('link', { name: 'Remix' }).getAttribute('href')).toContain('&film=' + willow.sha256);
  expect(request).toHaveBeenLastCalledWith(1003, willow.sha256, expect.any(AbortSignal));
  expect(request).toHaveBeenCalledTimes(3);
  unmount();
  expect(revoke).toHaveBeenCalledTimes(3);
});

it('opens the matching Milo script for every version when generation is locked', () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-27T12:00:00-05:00'));
  vi.spyOn(media, 'approvedShowcase').mockReturnValue(undefined);
  const route = '/marketing-studio/reel?template=1003';
  render(
    <MemoryRouter>
      <ReelShowcase card={verticalById.get(1003)!} route={route} onClose={vi.fn()} onUse={vi.fn()} />
    </MemoryRouter>,
  );
  for (const { home, sha256 } of templateClips(1003)) {
    fireEvent.click(screen.getByRole('button', { name: home }));
    const { recipe } = filmCard(1003, sha256);
    expect(document.querySelector('.rs-details blockquote').textContent).toContain(recipe.shots[0].line);
    expect(screen.getByRole('link', { name: 'Open editor' }).getAttribute('href')).toBe(route + '&film=' + sha256);
    expect(screen.queryByRole('link', { name: 'Remix' })).toBeNull();
  }
});

it('cancels an unfinished loop when switching and ignores its late response', async () => {
  let complete: (blob: Blob) => void;
  const pending = new Promise<Blob>((resolve) => { complete = resolve; });
  const request = vi.spyOn(studioVideoService, 'reelPreview')
    .mockReturnValueOnce(pending)
    .mockResolvedValueOnce(new Blob(['clean']));
  const create = vi.fn(() => 'blob:clean');
  vi.stubGlobal('URL', { createObjectURL: create, revokeObjectURL: vi.fn() });
  const card = verticalById.get(1003)!;
  render(<ReelShowcase card={card} onClose={vi.fn()} onUse={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Clean loop' }));
  expect(request.mock.calls[0][2].aborted).toBe(true);
  await screen.findByLabelText(card.recipe.name + ' loop without captions');
  await act(async () => complete(new Blob(['late'])));
  expect(create).toHaveBeenCalledOnce();
  expect(document.querySelectorAll('video')).toHaveLength(1);
  expect(document.querySelector('video').getAttribute('src')).toBe('blob:clean');
});

it('requests a protected full film with its existing poster and falls back to the story on failure', async () => {
  const request = vi.spyOn(studioVideoService, 'reelPreview').mockResolvedValue(new Blob(['film']));
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:demo', revokeObjectURL: vi.fn() });
  render(<ReelShowcase card={verticalById.get(1014)!} onClose={vi.fn()} onUse={vi.fn()} />);
  const video = (await screen.findByLabelText(
    verticalById.get(1014)!.recipe.name + ' demo',
  )) as HTMLVideoElement;
  expect(request).toHaveBeenCalledWith(
    1014,
    templateClips(1014)[0].sha256,
    expect.any(AbortSignal),
  );
  expect(video.getAttribute('src')).toBe('blob:demo');
  expect(video.getAttribute('poster')).toBe(verticalById.get(1014)!.cover);
  expect(request).toHaveBeenCalledOnce();
  expect(video.controls).toBe(true);
  expect(video.autoplay).toBe(false);
  fireEvent.error(video);
  expect(screen.getByText('AI demo home · Storyboard')).toBeTruthy();
  expect(screen.getByRole('status')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Retry preview' }));
  await screen.findByLabelText(verticalById.get(1014)!.recipe.name + ' demo');
  expect(request).toHaveBeenCalledTimes(2);
});

it('preserves the previous full tour script when only editing is available', () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-27T12:00:00-05:00'));
  vi.spyOn(media, 'approvedShowcase').mockReturnValue(undefined);
  const route = '/marketing-studio/reel?template=1015';
  const film = previewFilms(1015)[0];
  render(
    <MemoryRouter>
      <ReelShowcase card={verticalById.get(1015)!} route={route} onClose={vi.fn()} onUse={vi.fn()} />
    </MemoryRouter>,
  );
  expect(screen.queryByRole('group', { name: 'Video versions' })).toBeNull();
  expect(screen.queryByRole('link', { name: 'Remix' })).toBeNull();
  expect(screen.getByText(filmCard(1015, film.sha256).recipe.brief)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Open editor' }).getAttribute('href')).toBe(route);
});

it('switches both the protected preview and editable plan from the loop to both Gus tours', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2027-01-01T00:00:00-05:00'));
  const request = vi.spyOn(studioVideoService, 'reelPreview').mockResolvedValue(new Blob(['film']));
  const make = vi.fn(() => 'blob:' + request.mock.lastCall?.[1]);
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
  const [loop] = templateClips(1005);
  const [palm, citrus] = previewFilms(1005);
  await waitFor(() => expect(src()).toBe('blob:' + loop.sha256));
  expect(request).toHaveBeenCalledWith(1005, loop.sha256, expect.any(AbortSignal));
  expect(screen.getByRole('button', { name: loop.home }).getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByRole('link', { name: 'Remix' }).getAttribute('href')).toContain('&film=' + loop.sha256);
  fireEvent.click(screen.getByRole('button', { name: 'Palm House' }));
  await waitFor(() => expect(src()).toBe('blob:' + palm.sha256));
  expect(revoke).toHaveBeenCalledWith('blob:' + loop.sha256);
  expect(request).toHaveBeenLastCalledWith(1005, palm.sha256, expect.any(AbortSignal));
  expect(screen.getByText(filmCard(1005, palm.sha256).recipe.brief)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Citrus Villa' }));
  await waitFor(() => expect(src()).toBe('blob:' + citrus.sha256));
  expect(revoke).toHaveBeenCalledWith('blob:' + palm.sha256);
  expect(screen.getAllByText(/nap spots/).length).toBeGreaterThan(0);
  const hash = citrus.sha256;
  expect(request).toHaveBeenLastCalledWith(1005, hash, expect.any(AbortSignal));
  expect(screen.getByRole('link', { name: 'Remix' }).getAttribute('href')).toContain(
    '&film=' + hash + '&start=generate',
  );
  unmount();
  expect(revoke).toHaveBeenCalledWith('blob:' + citrus.sha256);
});
