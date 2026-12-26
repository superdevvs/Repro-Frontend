// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { V4Workspace } from '@/components/studio/v4/types';
import { studioWorkspaceService as work } from '@/services/studioWorkspaceService';
import { studioVideoService as video } from '@/features/studio-video/studioVideoService';
import type { VideoCatalog, VideoPrice, VideoTimeline } from '@/features/studio-video/types';
import { MediaContext } from '../media/useStudioMedia';
import { shootPhotos } from '../media/mediaApi';
import { Takes } from './Takes';
import { filmCard } from './verticals';

const auth = vi.hoisted(() => ({ user: { role: 'editing_manager' }, isImpersonating: false }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => auth }));
vi.mock('@/services/api', () => ({ apiClient: {} }));
vi.mock('@/components/studio/v4/StudioImage', () => ({ StudioImage: () => null }));
vi.mock('@/components/studio/v4/MediaPicker', () => ({ MediaPicker: () => null }));
vi.mock('@/features/studio-video/VideoInterest', () => ({ VideoInterest: () => null }));

const recipe = filmCard(1005).recipe;
const photos = shootPhotos({
  id: 'home',
  address: 'Willow Lane',
  city: '',
  state: '',
  zip: '',
  shootId: 48,
  coverId: '1',
  assetCount: 6,
  assets: ['Exterior', 'Foyer', 'Living', 'Patio', 'Pool', 'Deck'].map((name, i) => ({
    id: String(i + 1),
    thumbnail: 'image-' + i,
    fileId: i + 1,
    mime: 'image/jpeg',
    name,
  })),
});

function setup(role: string, { impersonating = false, mobile = false, empty = false } = {}) {
  auth.user.role = role;
  auth.isImpersonating = impersonating;
  vi.stubGlobal('matchMedia', () => ({
    matches: mobile,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.spyOn(work, 'list').mockResolvedValue([]);
  vi.spyOn(video, 'catalog').mockResolvedValue({
    creation: { enabled: false, continuousReel: true },
    effects: [],
  } as VideoCatalog);
  let draft: V4Workspace;
  vi.spyOn(video, 'validateTimeline').mockImplementation(async (timeline) => timeline as VideoTimeline);
  vi.spyOn(work, 'create').mockImplementation(async (input) => {
    draft = { ...input, id: 'reel', version: 5, status: 'draft' } as V4Workspace;
    return draft;
  });
  vi.spyOn(video, 'price').mockResolvedValue({ required: false } as VideoPrice);
  vi.spyOn(work, 'run').mockImplementation(async () => ({ ...draft, status: 'generating', progress: 15 }));
  vi.spyOn(work, 'get').mockImplementation(async () => ({
    ...draft,
    status: 'completed',
    videoFiles: {
      clips: { [draft.config.timeline.variants[0].clips[0].id]: 'private-preview' },
      renders: {},
    },
  }));
  const delivered = vi.fn();
  const openMedia = vi.fn();
  const signal = new AbortController().signal;
  render(
    <MediaContext.Provider
      value={{
        provided: true,
        restoring: false,
        selection: empty ? [] : photos,
        openMedia,
        clearMedia: vi.fn(),
      }}
    >
      <Takes
        recipe={recipe}
        index={0}
        check={() => signal}
        autoAttach
        startWithPhotos
        close={vi.fn()}
        onClips={delivered}
      />
    </MediaContext.Provider>,
  );
  return { openMedia, delivered };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const action = (name: string | RegExp) => screen.getByRole('button', { name });
const stage = () =>
  screen.getByLabelText('Reel workflow').querySelector('[aria-current="step"]')?.textContent;

it.each(['editing_manager', 'superadmin'])(
  'guides a direct %s through editable scenes and explicit approval',
  async (role) => {
    const { delivered } = setup(role, { mobile: role === 'editing_manager' });
    const shot = await screen.findByRole('button', { name: /^Scene 4,.*seconds/ });
    expect(stage()).toContain('Scenes');
    fireEvent.click(shot);
    expect(shot.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    const editor = screen.getByRole('textbox', { name: 'Direction for shot 4' });
    fireEvent.change(editor, { target: { value: '' } });
    expect((action('Review video order') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(action('Previous scene'));
    fireEvent.click(action('Go to scene 4'));
    fireEvent.change(editor, { target: { value: 'Follow the path to the pool' } });
    fireEvent.click(action('Move photo 4 earlier'));
    expect(work.create).not.toHaveBeenCalled();
    fireEvent.click(action('Review video order'));
    const approve = await screen.findByRole('button', { name: 'Approve and generate tour' });
    expect(stage()).toContain('Review');
    expect(screen.getByText(/uses provider resources/i)).toBeTruthy();
    expect(work.run).not.toHaveBeenCalled();
    fireEvent.click(approve);
    await screen.findByRole('progressbar', { name: 'Reel generation' });
    expect(stage()).toContain('Generate');
    expect(work.run).toHaveBeenCalledTimes(1);
    expect(work.run).toHaveBeenCalledWith('reel', 'generate', { version: 5, requestId: 'takes-reel-5' });
    expect(delivered).not.toHaveBeenCalled();
    fireEvent.click(action('Refresh'));
    await waitFor(() => expect(delivered).toHaveBeenCalledTimes(1));
    expect(stage()).toContain('Edit');
    expect(work.run).toHaveBeenCalledTimes(1);
  },
);

it('opens the existing media picker with the true minimum and scene count', async () => {
  const { openMedia } = setup('editing_manager', { empty: true });
  fireEvent.click(await screen.findByRole('button', { name: /Scene 1,.*Choose photos/ }));
  expect(openMedia).toHaveBeenCalledWith(expect.objectContaining({ min: 1, max: recipe.shots.length }));
  expect(work.create).not.toHaveBeenCalled();
  expect(work.run).not.toHaveBeenCalled();
});

it('explains the presenter photo blocker before approval', async () => {
  setup('superadmin');
  const summary = await screen.findByText(/^Presenter ·/);
  fireEvent.click(summary);
  fireEvent.click(action('My photo'));
  expect(await screen.findByText(/Add a photo in Presenter/)).toBeTruthy();
  expect((action('Review video order') as HTMLButtonElement).disabled).toBe(true);
  expect(work.create).not.toHaveBeenCalled();
});

it.each([
  ['admin', false],
  ['superadmin', true],
] as const)('leaves %s with impersonation %s on the normal workflow', async (role, impersonating) => {
  setup(role, { impersonating });
  await waitFor(() => expect(screen.getByLabelText('Direction for shot 6')).toBeTruthy());
  expect(screen.queryByLabelText('Reel workflow')).toBeNull();
  expect(work.run).not.toHaveBeenCalled();
});
