// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { studioWorkspaceService as work } from '@/services/studioWorkspaceService';
import type { V4Workspace } from '@/components/studio/v4/types';
import { studioVideoService as video } from '@/features/studio-video/studioVideoService';
import type { VideoCatalog, VideoPrice } from '@/features/studio-video/types';
import * as media from '../media/mediaApi';
import { MediaContext } from '../media/useStudioMedia';
import { Takes } from './Takes';
import { matchPhotos, photoRoom, shootPhoto } from './takePhotos';
import { recipes } from './recipes';
import { takeTimeline, type Recipe } from './reelModel';

vi.mock('@/services/api', () => ({ apiClient: {} }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: { role: 'editing_manager' } }) }));
vi.mock('@/components/studio/v4/StudioImage', () => ({ StudioImage: () => null }));
vi.mock('@/components/studio/v4/MediaPicker', () => ({ MediaPicker: () => null }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const recipe: Recipe = {
  ...recipes[0],
  shots: ['facade', 'kitchen', 'rear'].map((room, i) => ({
    clip: i,
    room,
    line: 'Scene ' + i,
    motion: 'Dolly to ' + room,
    fx: 'cut',
    sec: 4,
  })),
};
const listing: media.MediaShoot = {
  shootId: 21,
  id: 'listing',
  address: 'Main St',
  city: '',
  state: '',
  zip: '',
  assetCount: 4,
  coverId: 'source-1',
  assets: ['01 Kitchen.jpg', 'RearExterior.jpg', '03_front.jpg', 'Kitchen-2.jpg'].map((name, i) => ({
    name,
    id: 'source-' + i,
    thumbnail: 'private-' + i,
    mime: 'image/jpeg',
    fileId: i + 1,
  })),
};
const selection = media.shootPhotos(listing);
const ordered = [selection[2], selection[0], selection[1]].map(shootPhoto);
const timeline = takeTimeline(ordered.map(({ id }) => ({ mediaId: id, motion: 'Keep the floor plan' })));
const draft = {
  id: 'job',
  status: 'draft',
  presetId: 'video-editor',
  name: 'Ordered scenes',
  media: ordered,
  config: { timeline },
  version: 4,
} as V4Workspace;
const clips = timeline.variants[0].clips;
const completed: V4Workspace = {
  ...draft,
  status: 'completed',
  version: 6,
  videoFiles: { clips: Object.fromEntries(clips.map(({ id }) => [id, 'private-playback'])), renders: {} },
};
const price = {
  required: true,
  available: true,
  pricing: { totalPriceCents: 1350 },
  credits: { available: true, availableCents: 2000 },
  card: { available: true },
} as VideoPrice;

function setup(showListing = false) {
  const signal = new AbortController().signal;
  const check = () => signal;
  const onClips = vi.fn();
  vi.spyOn(media, 'mediaShoots').mockResolvedValue({ listings: [listing], hasMore: false });
  vi.spyOn(work, 'list').mockResolvedValue([{ ...completed, mediaCount: 3 }]);
  vi.spyOn(work, 'get').mockResolvedValue(completed);
  vi.spyOn(work, 'create').mockResolvedValue(draft);
  vi.spyOn(work, 'run').mockResolvedValue({ ...draft, status: 'generating' });
  vi.spyOn(video, 'catalog').mockResolvedValue({
    creation: { enabled: true },
    effects: [],
  } as VideoCatalog);
  vi.spyOn(video, 'validateTimeline').mockResolvedValue(timeline);
  vi.spyOn(video, 'price').mockResolvedValue(price);
  vi.spyOn(video, 'scenes');
  const view = (plan = recipe) => (
    <MediaContext.Provider
      value={{
        provided: true,
        restoring: false,
        openMedia: vi.fn(),
        clearMedia: vi.fn(),
        selection: showListing ? [{ ...selection[0], listingId: 'other', shootId: 6 }] : selection,
      }}
    >
      <Takes
        recipe={plan}
        check={check}
        autoAttach
        index={1}
        onClips={onClips}
        close={() => {}}
        listing={showListing ? listing : undefined}
        listingId={showListing ? listing.id : undefined}
      />
    </MediaContext.Provider>
  );
  const { rerender } = render(view());
  return { onClips, update: (plan?: Recipe) => rerender(view(plan)) };
}

async function approve() {
  await screen.findByText(/3 of 3 matched/);
  fireEvent.click(screen.getByRole('button', { name: 'Review video order' }));
  const button = await screen.findByText(/Use editing credit/);
  expect(button.textContent).toContain('$13.50');
  expect(work.run).not.toHaveBeenCalled();
  fireEvent.click(button);
}

it('reserves later exact names before matching rooms or filling unlabeled slots', () => {
  const shots = [...recipe.shots, { ...recipe.shots[1], room: selection[0].name }];
  expect(matchPhotos(shots, selection.map(shootPhoto)).map((p) => p.fileId)).toEqual([3, 4, 2, 1]);
  expect(matchPhotos(shots, [...ordered, ordered[0]])).toEqual([]);
  expect(photoRoom('01_GuestBed2.JPG')).toBe('bedroom');
  expect(photoRoom('03 Rear Exterior.jpg')).toBe('rear');
  expect(photoRoom('DSC0426.jpg')).toBeUndefined();
});

it('uses released previews from the current listing and allows a swap and replacement before checkout', async () => {
  setup(true);
  const choice = (await screen.findByLabelText('Photo for shot 1')) as HTMLSelectElement;
  expect(choice.value).toBe('file:3');
  expect(media.mediaShoots).toHaveBeenCalledWith({ shoots: [21] }, expect.any(AbortSignal));
  fireEvent.change(choice, { target: { value: 'file:2' } });
  expect((screen.getByLabelText('Photo for shot 3') as HTMLSelectElement).value).toBe('file:3');
  fireEvent.change(screen.getByLabelText('Photo for shot 2'), { target: { value: 'file:4' } });
  expect(work.create).not.toHaveBeenCalled();
  expect(video.price).not.toHaveBeenCalled();
  expect(video.scenes).not.toHaveBeenCalled();
  vi.mocked(video.validateTimeline).mockImplementationOnce(async (t) => ({ ...t, version: 2 }));
  vi.mocked(work.create).mockImplementationOnce(async (input) => ({ ...draft, ...input }));
  fireEvent.click(screen.getByRole('button', { name: 'Review video order' }));
  await screen.findByText(/Use editing credit/);
  const mediaIds = vi.mocked(work.create).mock.calls[0][0].media.map((item) => item.id);
  expect(mediaIds).toEqual(['file:2', 'file:4', 'file:3']);
  expect(work.run).not.toHaveBeenCalled();
});

it('does not price a saved draft that no longer matches validated scenes', async () => {
  setup();
  const altered = structuredClone(draft);
  altered.config.timeline.variants[0].clips.reverse();
  vi.mocked(work.create).mockResolvedValueOnce(altered);
  await screen.findByText(/3 of 3 matched/);
  fireEvent.click(screen.getByRole('button', { name: 'Review video order' }));
  await screen.findByText(/saved order changed/);
  expect(video.price).not.toHaveBeenCalled();
  expect(work.run).not.toHaveBeenCalled();
});

it('attaches a confirmed job exactly once after refresh, using only stable ordered references', async () => {
  const { onClips, update } = setup();
  await approve();
  await screen.findByText(/Keep this window open to add your takes/);
  expect(onClips).not.toHaveBeenCalled();
  expect(work.run).toHaveBeenCalledWith('job', 'generate', {
    version: 4,
    requestId: 'takes-job-4',
    billing: { funding: 'credits', expectedCents: 1350 },
  });
  fireEvent.click(screen.getByText('Refresh'));
  await waitFor(() => expect(onClips).toHaveBeenCalledTimes(1));
  update();
  expect(onClips).toHaveBeenCalledTimes(1);
  expect(onClips).toHaveBeenCalledWith(
    0,
    clips.map(({ id }, i) => ({
      id,
      kind: 'generated',
      workspace: 'job',
      duration: 5,
      name: 'Ordered scenes · ' + (i + 1),
    })),
  );
  expect(JSON.stringify(onClips.mock.calls)).not.toContain('private-');
});

it('reconciles a lost submit response without generating twice', async () => {
  const { onClips } = setup();
  vi.mocked(work.run).mockRejectedValueOnce(new Error('Lost connection'));
  await approve();
  await waitFor(() => expect(onClips).toHaveBeenCalledTimes(1));
  expect(work.run).toHaveBeenCalledTimes(1);
  expect(work.get).toHaveBeenCalledTimes(1);
});

it('polls a confirmed order and delivers on completion without requiring a second click', async () => {
  const { onClips } = setup();
  await screen.findByText(/3 of 3 matched/);
  fireEvent.click(screen.getByRole('button', { name: 'Review video order' }));
  const button = await screen.findByText(/Use editing credit/);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  await act(async () => {
    fireEvent.click(button);
  });
  expect(onClips).not.toHaveBeenCalled();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5000);
  });
  expect(onClips).toHaveBeenCalledTimes(1);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(10000);
  });
  expect(work.run).toHaveBeenCalledTimes(1);
  expect(work.get).toHaveBeenCalledTimes(1);
});

it('leaves the current edit unmodified when card checkout has not returned paid footage', async () => {
  const { onClips } = setup();
  vi.mocked(work.run).mockResolvedValueOnce({
    ...draft,
    status: 'generating',
    generation: { phase: 'payment', total: 3, submitted: 0, completed: 0 },
  });
  vi.spyOn(video, 'checkout').mockResolvedValue('https://checkout.invalid');
  await screen.findByText(/3 of 3 matched/);
  fireEvent.click(screen.getByRole('button', { name: 'Review video order' }));
  const card = await screen.findByText('Pay by card');
  expect(video.checkout).not.toHaveBeenCalled();
  fireEvent.click(card);
  await screen.findByText(/Open secure card checkout/);
  expect(onClips).not.toHaveBeenCalled();
  expect(work.run).toHaveBeenCalledWith('job', 'generate', {
    version: 4,
    requestId: 'takes-job-4',
    billing: { funding: 'card', expectedCents: 1350 },
  });
  fireEvent.click(screen.getByText('Library'));
  fireEvent.click(await screen.findByText(/Ordered scenes · generating/));
  await screen.findByText('Replace all shots');
  expect(onClips).not.toHaveBeenCalled();
});

it.each(['changed edit', 'reordered takes', 'incomplete files', 'different job'])(
  'leaves the editor untouched when delivery has %s',
  async (issue) => {
    const { onClips, update } = setup();
    await approve();
    await screen.findByText(/Keep this window open to add your takes/);
    const result = structuredClone(completed);
    if (issue === 'changed edit') update({ ...recipe, name: 'Revised' });
    if (issue === 'reordered takes') result.config.timeline.variants[0].clips.reverse();
    if (issue === 'incomplete files') delete result.videoFiles.clips[clips[1].id];
    if (issue === 'different job') result.id = 'other';
    vi.mocked(work.get).mockResolvedValueOnce(result);
    fireEvent.click(screen.getByText('Refresh'));
    await screen.findByText('Use take 1');
    expect(onClips).not.toHaveBeenCalled();
  },
);

it('reopens a completed library order for manual use without automatic replacement', async () => {
  const { onClips } = setup();
  fireEvent.click(await screen.findByText(/Ordered scenes · completed/));
  const replace = await screen.findByText('Replace all shots');
  expect(onClips).not.toHaveBeenCalled();
  fireEvent.click(replace);
  expect(onClips).toHaveBeenCalledTimes(1);
  expect(work.run).not.toHaveBeenCalled();
});
