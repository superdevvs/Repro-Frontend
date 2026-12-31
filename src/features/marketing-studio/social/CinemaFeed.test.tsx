import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, cleanup, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { it, expect, vi, afterEach, beforeEach } from 'vitest';
import { CinemaFeed } from './CinemaFeed';
import { templateClips } from '../reels/verticals';
import { studioVideoService } from '@/features/studio-video/studioVideoService';
import { useReelAvailability } from '../reels/useReelAvailability';

vi.mock('../reels/useReelAvailability', () => ({
  useReelAvailability: vi.fn(() => ({ canGenerate: true, checking: false })),
}));

vi.mock('./CinemaViewer', () => ({
  CinemaViewer: ({
    card,
    onStep,
    onClose,
  }: React.ComponentProps<typeof import('./CinemaViewer').CinemaViewer>) => (
    <div role="dialog">
      <span>{card.recipe.name}</span>
      <button onClick={() => onStep(1)}>Next Reel</button>
      <button onClick={onClose}>Close</button>
    </div>
  ),
}));
const open = vi.fn(),
  favorite = vi.fn(),
  onStudio = vi.fn(),
  scope = '7';
function setup(canRemix = true, listing = 'lane & park', favorites: string[] = []) {
  return render(
    <MemoryRouter>
      <CinemaFeed
        {...{ canRemix, listing, scope, open, favorite, onStudio, favorites }}
        previewOpen={false}
      />
    </MemoryRouter>,
  );
}
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(studioVideoService, 'reelPreview').mockResolvedValue(new Blob(['test']));
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = vi.fn(() => 'blob:test');
      static revokeObjectURL = vi.fn();
    },
  );
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
it('carries the exact film, listing and continuous tour through the direct staff CTA', async () => {
  const app = setup();
  const link = screen.getByRole('link', { name: 'Remix One Last Light' });
  expect(Object.fromEntries(new URL((link as HTMLAnchorElement).href).searchParams)).toEqual({
    template: '1026',
    listing: 'lane & park',
    film: templateClips(1026)[0].sha256,
    start: 'generate',
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(100);
  });
  expect(studioVideoService.reelPreview).toHaveBeenCalledTimes(1);
  expect(studioVideoService.reelPreview).toHaveBeenCalledWith(
    1026,
    templateClips(1026)[0].sha256,
    expect.any(AbortSignal),
  );
  expect(app.container.querySelector('video.cf-moving')).toBeInTheDocument();
  app.unmount();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test');
});
it('uses the viewer for visitors, pauses on preview, and opens a photo post with the correct template', async () => {
  setup(false);
  expect(screen.queryByRole('link', { name: /Remix/ })).toBeNull();
  press('I’m interested');
  expect(screen.getByRole('dialog')).toHaveTextContent('One Last Light');
  await act(async () => {
    await vi.advanceTimersByTimeAsync(6500);
  });
  press('Next Reel');
  expect(screen.getByRole('dialog')).toHaveTextContent('Pool Rules');
  press('Close');
  await act(async () => {
    await vi.advanceTimersByTimeAsync(6300);
  });
  expect(screen.getByRole('button', { name: 'Watch Room to Dream' })).toBeInTheDocument();
  press('Next feature');
  press('Use post');
  expect(open).toHaveBeenCalledWith(expect.objectContaining({ id: 'p09' }));
});
it('uses distinct icon-only formats on the spotlight, wall and Up next strip', () => {
  const { container } = setup();
  const post = screen.getByRole('button', { name: 'Preview Open house' });
  const reel = screen.getByRole('button', { name: 'Preview Thread the Arch' });
  expect(post).toHaveAttribute('aria-description', 'Post');
  expect(reel).toHaveAttribute('aria-description', 'Reel, 30s');
  const icon = (button: Element) => button.parentElement!.querySelector('.cf-label .cf-kind svg')!;
  expect(icon(post)).toBeInTheDocument();
  expect(icon(reel)).toBeInTheDocument();
  expect(icon(post).isEqualNode(icon(reel))).toBe(false);
  expect(icon(screen.getByRole('button', { name: 'Watch One Last Light' })).isEqualNode(icon(reel))).toBe(true);
  const queue = container.querySelectorAll('.cf-queue button');
  expect(queue).toHaveLength(5);
  for (const button of queue) {
    expect(button).toHaveAttribute('aria-description');
    expect(button).toHaveTextContent(/^$/);
    expect(button.querySelector('.cf-kind svg')).toBeInTheDocument();
  }
  for (const badge of container.querySelectorAll('.cf-kind')) {
    expect(badge).toHaveTextContent(/^$/);
    expect(badge).toHaveAttribute('aria-hidden', 'true');
  }
  press('Next feature');
  press('Next feature');
  const featured = screen.getByRole('button', { name: 'Watch Open house' });
  expect(icon(featured).isEqualNode(icon(post))).toBe(true);
});
it('fades the hovered card after 3 seconds and respects pause', async () => {
  const app = setup();
  const card = screen.getByRole('button', { name: 'Preview Thread the Arch' });
  fireEvent(card, Object.assign(new MouseEvent('pointerover', { bubbles: true }), { pointerType: 'mouse' }));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300);
  });
  expect(card.querySelector('video.cf-moving')).toBeInTheDocument();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(3100);
  });
  expect(card.querySelector('video.cf-moving')).toBeNull();
  press('Pause rotation');
  await act(async () => {
    await vi.advanceTimersByTimeAsync(13000);
  });
  expect(app.container.querySelector('[aria-label="Watch One Last Light"]')).toBeTruthy();
});
it('saves posts and Reels separately and preserves the Robbie brief across Studio changes', () => {
  const a = setup();
  press('Save Thread the Arch');
  expect(favorite).toHaveBeenCalledWith('reel-1025');
  press('Save Open house');
  expect(favorite).toHaveBeenCalledWith('p09');
  fireEvent.change(screen.getByLabelText('Your Reel idea'), { target: { value: 'A quiet garden tour' } });
  press('Browse Studio');
  expect(onStudio).toHaveBeenCalled();
  a.unmount();
  const b = setup(true, undefined, ['reel-1025']);
  press('Saved');
  expect(screen.queryByRole('button', { name: 'Preview Open house' })).toBeNull();
  expect(screen.getByLabelText('Your Reel idea')).toHaveValue('A quiet garden tour');
  b.unmount();
  setup(true, 'another');
  expect(screen.getByLabelText('Your Reel idea')).toHaveValue('');
});
it('keeps the editor available without a generation link if only clip creation is enabled', () => {
  vi.mocked(useReelAvailability).mockReturnValueOnce({ canGenerate: false, checking: false });
  setup();
  const link = screen.getByRole('link', { name: 'Open editor for One Last Light' });
  expect(link.getAttribute('href')).toContain('template=1026');
  expect(link.getAttribute('href')).not.toContain('start=generate');
});
it('keeps the original saved Step inside bookmark and the 30 second classic', () => {
  setup(true, undefined, ['private-tour']);
  press('Saved');
  expect(screen.getByRole('button', { name: 'Preview Step inside' })).toHaveAttribute(
    'aria-description',
    expect.stringContaining('30s'),
  );
  press('Save Step inside');
  expect(favorite).toHaveBeenCalledWith('private-tour');
});
it('streams a muted Beat tour directly on hover and opens its viewer', async () => {
  setup();
  const card = screen.getByRole('button', { name: 'Preview Beat tour' });
  expect(card).toHaveAttribute('aria-description', 'Reel, 26s');
  fireEvent(card, Object.assign(new MouseEvent('pointerover', { bubbles: true }), { pointerType: 'mouse' }));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300);
  });
  const video = card.querySelector('video.cf-moving');
  expect(video).toHaveAttribute('src', '/studio-video/beat-tour.mp4?v=brett2');
  expect(video).toHaveProperty('muted', true);
  expect(vi.mocked(studioVideoService.reelPreview).mock.calls.some(([id]) => id === 9001)).toBe(false);
  fireEvent.click(card);
  expect(screen.getByRole('dialog')).toHaveTextContent('Beat tour');
});

it('labels Milo as a loop and downloads only its muted story on hover', async () => {
  setup(true, undefined, ['reel-1003']);
  press('Saved');
  const card = screen.getByRole('button', { name: 'Preview Milo Gets a Vote' });
  expect(card).toHaveAttribute('aria-description', 'Reel, 30s loop');
  expect(card).not.toHaveTextContent('30s loop');
  const [story] = templateClips(1003);
  fireEvent(card, Object.assign(new MouseEvent('pointerover', { bubbles: true }), { pointerType: 'mouse' }));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300);
  });
  const requests = vi.mocked(studioVideoService.reelPreview).mock.calls.filter(([id]) => id === 1003);
  expect(requests).toEqual([[1003, story.sha256, expect.any(AbortSignal)]]);
  expect(card.querySelector('video.cf-moving')).toHaveProperty('muted', true);
  fireEvent.click(card);
  expect(screen.getByRole('dialog')).toHaveTextContent('Milo Gets a Vote');
});
it('does not fetch autoplay videos in reduced motion mode', () => {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  setup(false);
  expect(studioVideoService.reelPreview).not.toHaveBeenCalled();
  press('Next feature');
  expect(screen.getByRole('button', { name: 'Watch Room to Dream' })).toBeInTheDocument();
});
