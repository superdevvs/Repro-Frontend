import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { studioVideoService } from '@/features/studio-video/studioVideoService';
import type { VideoCatalog } from '@/features/studio-video/types';
import { templateClips, verticalById } from '../reels/verticals';
import { CinemaViewer } from './CinemaViewer';
import { ClassicLikeButton } from './ClassicLikeButton';

const session = vi.hoisted(() => ({ user: { id: 17, role: 'editing_manager' }, isImpersonating: false }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => session }));
vi.mock('@/services/api', () => ({ apiClient: {} }));
// Exercise both a newly published Classic and the no-film fallback independently of release timing.
vi.mock('../reels/reviewedFilms.json', async (original) => ({
  default: {
    ...(await original<{ default: typeof import('../reels/reviewedFilms.json') }>()).default,
    1089: [{ home: 'Demo house', sha256: 'a'.repeat(64) }, { home: 'Clean tour', sha256: 'b'.repeat(64), clean: true }],
    1020: [
      { home: 'Brett Manor', sha256: 'c'.repeat(64), previewSeconds: 44 },
      { home: 'Clean', sha256: 'd'.repeat(64), previewSeconds: 44, clean: true },
    ],
    1126: [],
  },
}));

const request = vi.spyOn(studioVideoService, 'reelPreview');
const catalog = vi.spyOn(studioVideoService, 'catalog');
const create = vi.fn();
const revoke = vi.fn();
const close = vi.fn(), step = vi.fn(), save = vi.fn();
let wide = false;
let reduced = false;

beforeEach(() => {
  session.user.role = 'editing_manager';
  session.isImpersonating = false;
  wide = false;
  reduced = false;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-27T00:00:00Z'));
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('min-width') ? wide : reduced,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.stubGlobal('PointerEvent', MouseEvent);
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = create;
    static revokeObjectURL = revoke;
  });
  request.mockResolvedValue(new Blob(['film'], { type: 'video/mp4' }));
  catalog.mockResolvedValue({ creation: { enabled: false, continuousReel: true } } as VideoCatalog);
  create.mockImplementation(() => 'blob:clip-' + create.mock.calls.length);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.clearAllMocks();
  sessionStorage.clear();
});

function open(id: number, card = verticalById.get(id)!, like?: React.ReactNode) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <CinemaViewer card={card} onClose={close} listing="lane & park" onStep={step} onSave={save} saved={false} like={like} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const remix = () => Object.fromEntries(new URL((screen.getByRole('link', { name: 'Remix' }) as HTMLAnchorElement).href).searchParams);

it.each(['client', 'editing_manager'])('keeps the full 44s seek range and the 30s order distinct for %s', async (role) => {
  session.user.role = role;
  open(1020);
  await waitFor(() => expect(document.querySelector('video')).toBeTruthy());
  const video = document.querySelector('video')!;
  expect(screen.getByText(/44s preview · 30s Remix/)).toBeTruthy();
  const slider = screen.getByRole('slider') as HTMLInputElement;
  expect(slider.max).toBe('44');
  Object.defineProperty(video, 'duration', { value: 44 });
  fireEvent.loadedMetadata(video);
  fireEvent.change(slider, { target: { value: '42.5' } });
  expect(video.currentTime).toBe(42.5);
  fireEvent.timeUpdate(video);
  expect(screen.getByText('0:42 / 0:44')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Clean' }));
  await waitFor(() => expect(document.querySelector('video')?.src).toBe('blob:clip-2'));
  const clean = document.querySelector('video')!;
  fireEvent.loadedMetadata(clean);
  expect(clean.currentTime).toBe(42.5);
  if (role === 'client') expect(screen.queryByRole('link', { name: 'Remix' })).toBeNull();
  else expect(remix().film).toBe('d'.repeat(64));
});

it('streams Beat tour directly with sound and seeking, without requesting a worker film', () => {
  open(9001);
  const video = screen.getByLabelText('Beat tour film') as HTMLVideoElement;
  expect(video.getAttribute('src')).toBe('/studio-video/beat-tour.mp4?v=brett2');
  expect(screen.getByLabelText('Playback position').getAttribute('max')).toBe('26');
  fireEvent.click(screen.getByLabelText('Unmute'));
  expect(video.muted).toBe(false);
  const link = screen.getByRole('link', { name: 'Open editor' }) as HTMLAnchorElement;
  expect(Object.fromEntries(new URL(link.href).searchParams)).toEqual({ template: '9001', listing: 'lane & park' });
  expect(request).not.toHaveBeenCalled();
});

it.each(['editing_manager', 'superadmin'])('plays a reviewed film and keeps the exact %s order on Remix', async (role) => {
  session.user.role = role;
  const { unmount } = open(1005);
  const films = templateClips(1005);
  await waitFor(() => expect(HTMLMediaElement.prototype.play).toHaveBeenCalled());
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith(1005, films[0].sha256, expect.any(AbortSignal));
  expect(remix()).toEqual({ template: '1005', film: films[0].sha256, listing: 'lane & park', start: 'generate' });
  const modal = screen.getByRole('dialog');
  fireEvent.keyDown(modal, { key: 'ArrowRight' });
  expect(request).toHaveBeenCalledWith(1005, films[1].sha256, expect.any(AbortSignal));
  await waitFor(() => expect(create).toHaveBeenCalledTimes(2));
  expect(remix().film).toBe(films[1].sha256);
  fireEvent.keyDown(modal, { key: 'ArrowLeft' });
  expect(remix().film).toBe(films[0].sha256);
  expect(request).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByLabelText('Save Reel'));
  expect(save).toHaveBeenCalledOnce();
  fireEvent.keyDown(modal, { key: 'ArrowUp' });
  fireEvent.keyDown(modal, { key: 'ArrowDown' });
  expect(step.mock.calls).toEqual([[-1], [1]]);
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(close).toHaveBeenCalledOnce();
  unmount();
  expect(revoke).toHaveBeenCalledWith('blob:clip-1');
  expect(revoke).toHaveBeenCalledWith('blob:clip-2');
});

it('loops Milo on demand, keeps time and sound between edits, and preserves each exact Remix', async () => {
  wide = true;
  const [story, clean, willow] = templateClips(1003);
  open(1003);
  const video = await screen.findByLabelText('Milo Gets a Vote captioned loop') as HTMLVideoElement;
  expect(video.loop).toBe(true);
  expect(screen.getByText('30s loop')).toBeTruthy();
  expect(screen.getByRole('slider').getAttribute('max')).toBe('30');
  expect(screen.getByRole('button', { name: 'Story', pressed: true })).toBeTruthy();
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith(1003, story.sha256, expect.any(AbortSignal));
  expect(remix().film).toBe(story.sha256);
  fireEvent.click(screen.getByLabelText('Unmute'));
  fireEvent.timeUpdate(video, { target: { currentTime: 12.5 } });
  fireEvent.click(screen.getByRole('button', { name: 'Clean' }));
  const alternate = await screen.findByLabelText('Milo Gets a Vote clean loop') as HTMLVideoElement;
  fireEvent.loadedMetadata(alternate);
  expect(alternate.currentTime).toBe(12.5);
  expect(alternate.loop).toBe(true);
  expect(alternate.muted).toBe(false);
  expect(screen.getByLabelText('Mute')).toBeTruthy();
  expect(remix().film).toBe(clean.sha256);
  expect(request).toHaveBeenCalledTimes(2);
  expect(request).toHaveBeenCalledWith(1003, clean.sha256, expect.any(AbortSignal));
  fireEvent.click(screen.getByRole('button', { name: 'Story' }));
  const again = await screen.findByLabelText('Milo Gets a Vote captioned loop') as HTMLVideoElement;
  fireEvent.loadedMetadata(again);
  expect(again.currentTime).toBe(12.5);
  expect(request).toHaveBeenCalledTimes(2);
  const dialog = screen.getByRole('dialog');
  fireEvent.keyDown(dialog, { key: 'ArrowLeft' });
  expect(remix().film).toBe(willow.sha256);
  await screen.findByLabelText('Milo Gets a Vote film');
  expect(screen.getByRole('slider').getAttribute('max')).toBe('30');
  expect(screen.getByLabelText('Mute')).toBeTruthy();
  expect(request).toHaveBeenCalledTimes(3);
});

it('keeps the clean loop playable on mobile while beta access stays locked', async () => {
  session.user.role = 'client';
  open(1003);
  await screen.findByLabelText('Milo Gets a Vote captioned loop');
  fireEvent.click(screen.getByRole('button', { name: 'Clean' }));
  await screen.findByLabelText('Milo Gets a Vote clean loop');
  expect(screen.getByRole('button', { name: 'Clean', pressed: true })).toBeTruthy();
  expect(screen.getByRole('timer')).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Remix' })).toBeNull();
  expect(catalog).not.toHaveBeenCalled();
});

it.each(['phone', 'desktop'])('keeps Save above and Like before Remix without directional buttons on %s', async (view) => {
  wide = view === 'desktop';
  const toggle = vi.fn();
  open(1003, undefined, (
    <ClassicLikeButton className="cv-like" title="Milo Gets a Vote" count={101} liked={false} onToggle={toggle} />
  ));
  const action = await screen.findByRole('link', { name: 'Remix' });
  const bookmark = screen.getByRole('button', { name: 'Save Reel', pressed: false });
  const heart = screen.getByRole('button', { name: 'Like Milo Gets a Vote, 101 likes', pressed: false });
  expect(screen.queryAllByRole('button', { name: /^(Previous|Next) (Reel|variation)\b/ })).toHaveLength(0);
  expect(bookmark.closest('.cv-top')).toBeTruthy();
  const actions = action.closest('.cv-actions')!;
  expect(Array.from(actions.querySelectorAll('button, a')).slice(0, 2)).toEqual([heart, action]);

  fireEvent.click(heart);
  expect(toggle).toHaveBeenCalledOnce();
  expect(save).not.toHaveBeenCalled();
  fireEvent.click(bookmark);
  expect(save).toHaveBeenCalledOnce();
  expect(toggle).toHaveBeenCalledOnce();
  expect(step).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
  expect(remix().film).toBe(templateClips(1003)[0].sha256);
});

it.each(['phone', 'desktop'])('selects variations directly and loads only the chosen films on %s', async (view) => {
  wide = view === 'desktop';
  open(1007);
  const films = templateClips(1007);
  const dot = (index: number, pressed: boolean) =>
    screen.getByRole('button', { name: 'Show ' + films[index].home, pressed });
  await screen.findByRole('link', { name: 'Remix' });
  await waitFor(() => expect(create).toHaveBeenCalledOnce());
  expect(request).toHaveBeenCalledTimes(1);
  expect(dot(0, true)).toBeTruthy();
  expect(dot(1, false)).toBeTruthy();
  fireEvent.click(dot(2, false));
  await waitFor(() => expect(create).toHaveBeenCalledTimes(2));
  expect(dot(2, true)).toBeTruthy();
  expect(remix().film).toBe(films[2].sha256);
  fireEvent.click(dot(0, false));
  expect(remix().film).toBe(films[0].sha256);
  expect(request.mock.calls.map(([, hash]) => hash)).toEqual([films[0].sha256, films[2].sha256]);
  expect(step).not.toHaveBeenCalled();
});

it('allows one vertical wheel step per gesture, skips fake variants and cancels pending reads', async () => {
  let resolve: (blob: Blob) => void;
  request.mockReturnValueOnce(new Promise((ok) => { resolve = ok; }));
  const { unmount } = open(1026);
  const modal = screen.getByRole('dialog');
  expect(screen.queryByRole('button', { name: /^Show / })).toBeNull();
  fireEvent.wheel(modal, { deltaY: 70 });
  fireEvent.wheel(modal, { deltaY: 40 });
  expect(step.mock.calls).toEqual([[1]]);
  const signal = request.mock.calls[0][2];
  unmount();
  expect(signal.aborted).toBe(true);
  await act(async () => resolve(new Blob(['late'])));
  expect(create).not.toHaveBeenCalled();
});

it('shows the first-entry cue once and navigates both ways on each swipe axis', async () => {
  const screen1 = open(1005);
  const films = templateClips(1005);
  expect(screen.getByText('Swipe up for the next Reel')).toBeTruthy();
  await waitFor(() => expect(create).toHaveBeenCalledOnce());
  const el = document.querySelector('.cv-play')!;
  const swipe = (type: string, x: number, y: number) => {
    const e = new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: y });
    Object.defineProperties(e, { isPrimary: { value: true }, pointerId: { value: 1 } });
    fireEvent(el, e);
  };
  swipe('pointerdown', 284, 420);
  swipe('pointerup', 81, 415);
  expect(remix().film).toBe(films[1].sha256);
  swipe('pointerdown', 81, 415);
  swipe('pointerup', 284, 420);
  expect(remix().film).toBe(films[0].sha256);
  swipe('pointerdown', 140, 390);
  swipe('pointerup', 145, 90);
  swipe('pointerdown', 145, 90);
  swipe('pointerup', 140, 390);
  expect(step.mock.calls).toEqual([[1], [-1]]);
  screen1.unmount();
  open(1026);
  await waitFor(() => expect(screen.getByLabelText('Pause Reel')).toBeTruthy());
  expect(screen.queryByText('Swipe up for the next Reel')).toBeNull();
});

it('keeps reduced-motion playback manual and makes a failed video retriable', async () => {
  reduced = true;
  request.mockRejectedValueOnce(new Error('unavailable'));
  open(1026);
  expect(await screen.findByText('Retry')).toBeTruthy();
  expect(screen.queryByText('Swipe up for the next Reel')).toBeNull();
  fireEvent.click(screen.getByText('Retry'));
  await waitFor(() => expect(create).toHaveBeenCalledOnce());
  expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText('Play Reel'));
  expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
});

it.each([['client', false], ['superadmin', true], ['editing_manager', true]] as const)(
  'gates generation for %s with impersonation %s during beta',
  async (role, impersonating) => {
    session.user.role = role;
    session.isImpersonating = impersonating;
    open(1026);
    await screen.findByLabelText('One Last Light film');
    expect(screen.getByRole('timer')).toBeTruthy();
    expect(catalog).not.toHaveBeenCalled();
    expect(screen.queryByRole('link', { name: 'Remix' })).toBeNull();
    expect(!!screen.queryByRole('button', { name: /interested/i })).toBe(!impersonating);
  },
);

it('requests a Classic by private ID and remixes the selected clean edition under the original bookmark', async () => {
  session.user.role = 'client';
  vi.setSystemTime(new Date('2027-01-01T05:00:00Z'));
  open(0);
  const first = await screen.findByLabelText('Step inside captioned film');
  expect(request).toHaveBeenCalledWith(1089, 'a'.repeat(64), expect.any(AbortSignal));
  fireEvent.timeUpdate(first, { target: { currentTime: 7.5 } });
  fireEvent.click(screen.getByRole('button', { name: 'Clean' }));
  const clean = await screen.findByLabelText('Step inside clean film') as HTMLVideoElement;
  fireEvent.loadedMetadata(clean);
  expect(clean.currentTime).toBe(7.5);
  expect(request).toHaveBeenCalledWith(1089, 'b'.repeat(64), expect.any(AbortSignal));
  expect(remix()).toEqual({ template: '0', film: 'b'.repeat(64), listing: 'lane & park', start: 'generate' });
});

it('uses the real template without substituting a sample when no film exists', async () => {
  open(1126);
  expect(screen.getByText('Photo preview')).toBeTruthy();
  expect(screen.queryByRole('slider')).toBeNull();
  expect(request).not.toHaveBeenCalled();
  await screen.findByRole('link', { name: 'Remix' });
  expect(remix()).toEqual({ template: '1126', listing: 'lane & park', start: 'generate' });
});

it('uses launch eligibility after the beta window', async () => {
  session.user.role = 'client';
  vi.setSystemTime(new Date('2027-01-01T05:00:00Z'));
  open(1026);
  await screen.findByLabelText('One Last Light film');
  expect(screen.queryByRole('timer')).toBeNull();
  await screen.findByRole('link', { name: 'Remix' });
  expect(remix().start).toBe('generate');
});

it('opens the editor without a generation shortcut for an unsupported cut', () => {
  const card = verticalById.get(1126)!;
  open(1126, { ...card, recipe: { ...card.recipe, shots: card.recipe.shots.slice(0, 2) } });
  expect(screen.queryByRole('link', { name: 'Remix' })).toBeNull();
  const editor = screen.getByRole('link', { name: 'Open editor' });
  expect(editor.getAttribute('href')).not.toContain('start=generate');
  expect(catalog).not.toHaveBeenCalled();
});

it('allows continuous tours when classic rendering is switched off', async () => {
  catalog.mockResolvedValueOnce({ creation: { enabled: false, continuousReel: true } } as VideoCatalog);
  open(1026);
  expect(screen.getByText('Checking access…')).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Remix' })).toBeNull();
  await screen.findByRole('link', { name: 'Remix' });
  expect(remix().start).toBe('generate');
});

it.each(['disabled', 'absent', 'unreachable'])('keeps the chosen cut in the editor if tours are %s', async (state) => {
  if (state === 'unreachable') catalog.mockRejectedValueOnce(new Error('Offline'));
  else catalog.mockResolvedValueOnce({
    creation: state === 'disabled' ? { enabled: true, continuousReel: false } : undefined,
  } as VideoCatalog);
  open(1005);
  const editor = await screen.findByRole('link', { name: 'Open editor' });
  expect(screen.queryByRole('link', { name: 'Remix' })).toBeNull();
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' });
  await waitFor(() => expect(create).toHaveBeenCalledTimes(2));
  expect(Object.fromEntries(new URL((editor as HTMLAnchorElement).href).searchParams)).toEqual({
    template: '1005', film: templateClips(1005)[1].sha256, listing: 'lane & park',
  });
  expect(catalog).toHaveBeenCalledOnce();
});
