import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { studioVideoService } from '@/features/studio-video/studioVideoService';
import type { VideoCatalog } from '@/features/studio-video/types';
import { templateClips, verticalById } from '../reels/verticals';
import { CinemaViewer } from './CinemaViewer';

const session = vi.hoisted(() => ({ user: { id: 17, role: 'editing_manager' }, isImpersonating: false }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => session }));
vi.mock('@/services/api', () => ({ apiClient: {} }));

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

function open(id: number, card = verticalById.get(id)!) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <CinemaViewer card={card} onClose={close} listing="lane & park" onStep={step} onSave={save} saved={false} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const remix = () => Object.fromEntries(new URL((screen.getByRole('link', { name: 'Remix' }) as HTMLAnchorElement).href).searchParams);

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

it('uses only the two distinct neighboring homes as clickable desktop covers', async () => {
  wide = true;
  open(1007);
  const films = templateClips(1007);
  await waitFor(() => expect(create).toHaveBeenCalledTimes(3));
  expect(document.querySelectorAll('.cv-alt video')).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'Previous variation · ' + films[2].home }));
  expect(remix().film).toBe(films[2].sha256);
  fireEvent.click(screen.getByRole('button', { name: 'Next variation · ' + films[0].home }));
  expect(remix().film).toBe(films[0].sha256);
  expect(request).toHaveBeenCalledTimes(3);
});

it('allows one vertical wheel step per gesture, skips fake variants and cancels pending reads', async () => {
  let resolve: (blob: Blob) => void;
  request.mockReturnValueOnce(new Promise((ok) => { resolve = ok; }));
  const { unmount } = open(1026);
  const modal = screen.getByRole('dialog');
  expect(screen.queryByRole('button', { name: /variation/ })).toBeNull();
  fireEvent.wheel(modal, { deltaY: 70 });
  fireEvent.wheel(modal, { deltaY: 40 });
  expect(step.mock.calls).toEqual([[1]]);
  const signal = request.mock.calls[0][2];
  unmount();
  expect(signal.aborted).toBe(true);
  await act(async () => resolve(new Blob(['late'])));
  expect(create).not.toHaveBeenCalled();
});

it('shows the first-entry cue once and switches variations by horizontal swipe', async () => {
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
  swipe('pointerdown', 140, 390);
  swipe('pointerup', 145, 90);
  expect(step).toHaveBeenCalledWith(1);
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
