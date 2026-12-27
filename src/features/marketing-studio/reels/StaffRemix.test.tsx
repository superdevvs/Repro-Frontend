// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { V4Workspace } from '@/components/studio/v4/types';
import { studioWorkspaceService as work } from '@/services/studioWorkspaceService';
import { studioVideoService as video } from '@/features/studio-video/studioVideoService';
import type { VideoCatalog, VideoPrice, VideoTimeline } from '@/features/studio-video/types';
import { MediaContext } from '../media/useStudioMedia';
import { shootPhotos } from '../media/mediaApi';
import { Takes } from './Takes';
import { matchPhotos, shootPhoto } from './takePhotos';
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

function setup(role: string, {
  impersonating = false, mobile = false, empty = false, plan = recipe,
  selection = photos, setupKey = '',
} = {}) {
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
        selection: empty ? [] : selection,
        openMedia,
        clearMedia: vi.fn(),
      }}
    >
      <Takes
        recipe={plan}
        setupKey={setupKey}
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

const milo = filmCard(1003).recipe;
const angles = ['Kitchen', 'Balcony', 'Deck west', 'Living', 'Dining', 'Yard south', 'Yard north', 'Deck east']
  .map((name, i) => ({ ...photos[0], name, id: String(i + 1), fileId: i + 1 }));
const photo = (n: number) => screen.getByLabelText('Photo for shot ' + n) as HTMLSelectElement;
const route = () => milo.shots.map((_, i) => photo(i + 1).value);

it('reserves every room for unlabeled loop selections before filling repeated angles', () => {
  const views = angles.map((item) => shootPhoto({ ...item, name: 'DSC' + item.id + '.jpg' }));
  const ordered = (count: number) =>
    matchPhotos(milo.shots, views.slice(0, count), true, milo.loop).map((item) => item.fileId);
  expect(ordered(4)).toEqual([]);
  expect(ordered(5)).toEqual([1, 2, 3, 4, 1, 5, 5, 1]);
  expect(ordered(7)).toEqual([1, 2, 3, 4, 5, 6, 7, 1]);
  expect(matchPhotos(milo.shots, [...views, { ...views[0], shootId: 12 }], true, milo.loop)).toEqual([]);
});

it('matches the deck in the signed-in picker and changes both ends when either photo is replaced', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2027-01-02T12:00:00Z'));
  const { openMedia } = setup('client', { plan: milo, selection: angles });
  await screen.findByLabelText('Photo for shot 8');
  expect(route()).toEqual([3, 4, 5, 1, 8, 6, 7, 3].map((id) => 'file:' + id));
  expect(screen.getByText(/Scenes 1 and 8 share/)).toBeTruthy();
  fireEvent.change(photo(8), { target: { value: 'file:2' } });
  expect(photo(1).value).toBe('file:2');
  fireEvent.change(photo(1), { target: { value: 'file:3' } });
  expect(photo(8).value).toBe('file:3');
  fireEvent.click(action('Change photos'));
  expect(openMedia).toHaveBeenCalledWith(expect.objectContaining({ min: 1, max: 7 }));
  const picker = openMedia.mock.calls[0][0];
  expect(picker.selected).toHaveLength(7);
  await act(async () => picker.onApply(angles.slice(0, 7)));
  expect(route()).toEqual([1, 2, 3, 4, 5, 6, 7, 1].map((id) => 'file:' + id));
  fireEvent.click(action('Review video order'));
  await waitFor(() => expect(work.create).toHaveBeenCalledTimes(1));
  const draft = vi.mocked(work.create).mock.calls[0][0];
  expect(draft.media).toHaveLength(7);
  expect(draft.config.timeline.variants[0].clips.map((c) => c.mediaId)).toEqual(
    [1, 2, 3, 4, 5, 6, 7, 1].map((id) => 'file:' + id),
  );
  expect(work.run).not.toHaveBeenCalled();
});

it('keeps the opening and return linked through staff swaps and reopens edits from authorized photos', async () => {
  const options = { plan: milo, selection: angles, mobile: true, setupKey: 'staff-milo' };
  setup('editing_manager', options);
  await screen.findByLabelText('Photo for shot 8');
  const select = (n: number) => fireEvent.click(action(new RegExp('^Scene ' + n + ',')));
  const original = route();
  select(8);
  fireEvent.click(action('Move photo 8 earlier'));
  expect(photo(1).value).toBe(original[6]);
  expect(photo(8).value).toBe(original[6]);
  expect(photo(7).value).toBe(original[0]);
  select(7);
  fireEvent.click(action('Move photo 7 later'));
  expect(route()).toEqual(original);
  select(1);
  fireEvent.click(action('Move photo 1 later'));
  expect(photo(8).value).toBe(original[1]);
  select(2);
  fireEvent.click(action('Move photo 2 earlier'));
  expect(route()).toEqual(original);
  fireEvent.change(photo(2), { target: { value: 'file:2' } });
  expect(photo(8).value).toBe(original[0]);
  const edited = route();
  cleanup();
  setup('editing_manager', options);
  await screen.findByText(/Recovered scene edits/);
  expect(route()).toEqual(edited);
  expect(work.create).not.toHaveBeenCalled();
  expect(work.run).not.toHaveBeenCalled();
  sessionStorage.removeItem('staff-milo:loop:0,1,2,3,4,5,6,7');
});

it('saves a locked loop as a draft with no pricing or generation', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-29T12:00:00Z'));
  setup('client', { plan: milo, selection: angles });
  await screen.findByLabelText('Photo for shot 8');
  expect(photo(8).value).toBe(photo(1).value);
  fireEvent.click(action('Save shot plan'));
  await waitFor(() => expect(work.create).toHaveBeenCalledTimes(1));
  expect(video.price).not.toHaveBeenCalled();
  expect(work.run).not.toHaveBeenCalled();
});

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

it('reserves the last beat for the opening photo in the loop picker', async () => {
  const { openMedia } = setup('editing_manager', { empty: true });
  fireEvent.click(await screen.findByRole('button', { name: /Scene 1,.*Choose photos/ }));
  expect(recipe.loop).toBe(true);
  expect(openMedia).toHaveBeenCalledWith(expect.objectContaining({ min: 1, max: recipe.shots.length - 1 }));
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
