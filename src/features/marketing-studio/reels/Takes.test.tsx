// @vitest-environment jsdom
import { MediaContext } from '../media/useStudioMedia';
import type { OpenMediaOptions } from '../media/types';
import { studio } from '../social/studioApi';
import { filmCard, previewFilms, verticalById } from './verticals';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { V4Workspace } from '@/components/studio/v4/types';
import { studioWorkspaceService as work } from '@/services/studioWorkspaceService';
import { studioVideoService as video } from '@/features/studio-video/studioVideoService';
import type { VideoCatalog, VideoPrice } from '@/features/studio-video/types';
import { Takes } from './Takes';
import { recipes } from './recipes';
import { takeTimeline } from './reelModel';

vi.mock('@/services/api', () => ({ apiClient: {} }));
const viewer = vi.hoisted(() => ({ role: 'superadmin' }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: viewer }) }));
vi.mock('@/components/studio/v4/StudioImage', () => ({ StudioImage: () => null }));
vi.mock('@/components/studio/v4/MediaPicker', () => ({
  MediaPicker: ({ onSelect, onClose }) => (
    <button
      onClick={() => {
        onSelect([{ kind: 'image', id: 'file:12', name: 'House' }]);
        onClose();
      }}
    >
      Home photo
    </button>
  ),
}));
afterEach(() => {
  cleanup();
  viewer.role = 'superadmin';
  vi.useRealTimers();
  vi.restoreAllMocks();
});
function open(enabled = true, jobs: Awaited<ReturnType<typeof work.list>> = []) {
  const onClips = vi.fn();
  vi.spyOn(work, 'list').mockResolvedValue(jobs);
  vi.spyOn(video, 'catalog').mockResolvedValue({ creation: { enabled }, effects: [] } as VideoCatalog);
  vi.spyOn(work, 'run');
  const signal = new AbortController().signal;
  render(<Takes recipe={recipes[0]} index={0} check={() => signal} close={() => {}} onClips={onClips} />);
  return onClips;
}

it.each([[0, 'Female'], [1, 'Male'], [-1, 'Male']] as const)(
  'starts the selected Pocket Tour film %i with the %s presenter', async (index, label) => {
    const film = previewFilms(1001)[index]?.sha256;
    const { recipe } = filmCard(1001, film);
    vi.spyOn(work, 'list').mockResolvedValue([]);
    vi.spyOn(video, 'catalog').mockResolvedValue({ creation: { enabled: true, continuousReel: true }, effects: [] } as VideoCatalog);
    render(<Takes recipe={recipe} index={0} check={() => new AbortController().signal} close={vi.fn()} onClips={vi.fn()} />);
    expect(await screen.findByRole('button', { name: label, pressed: true })).toBeTruthy();
  },
);

it('keeps photo selection and scene drafts available but never quotes or submits a locked video', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-28T12:00:00Z'));
  viewer.role = 'admin';
  const timeline = takeTimeline([{ mediaId: 'file:12', motion: 'Push toward the door' }]);
  const draft = {
    id: 'job',
    status: 'draft',
    name: 'Studio take',
    media: [{ id: 'file:12' }],
    config: { timeline },
  } as V4Workspace;
  vi.spyOn(video, 'validateTimeline').mockResolvedValue(timeline);
  vi.spyOn(work, 'create').mockResolvedValue(draft);
  const price = vi.spyOn(video, 'price');
  const checkout = vi.spyOn(video, 'checkout');
  open();
  expect(screen.getByRole('timer')).toBeTruthy();
  fireEvent.click(await screen.findByRole('button', { name: /Choose photos/ }));
  fireEvent.click(screen.getByText('Home photo'));
  fireEvent.click(screen.getByText('Save shot plan'));
  await screen.findByText('Studio take');
  expect(screen.getByRole('timer')).toBeTruthy();
  expect(screen.queryByText(/Generate takes|Check total|Use editing credit|Pay by card/)).toBeNull();
  expect(price).not.toHaveBeenCalled();
  expect(checkout).not.toHaveBeenCalled();
  expect(work.run).not.toHaveBeenCalled();
});

it('allows checking an existing order but never resumes a locked payment', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-28T12:00:00Z'));
  viewer.role = 'client';
  const job = {
    id: 'working',
    presetId: 'video-editor',
    name: 'Earlier order',
    status: 'generating',
    generation: { phase: 'payment' },
    media: [],
    config: {},
  } as V4Workspace;
  vi.spyOn(work, 'get').mockResolvedValue(job);
  const checkout = vi.spyOn(video, 'checkout');
  open(true, [{ ...job, mediaCount: 1 }]);
  fireEvent.click(await screen.findByText(/Earlier order/));
  await screen.findByText('Refresh');
  expect(screen.getByRole('timer')).toBeTruthy();
  expect(screen.queryByText(/Get payment link|Open secure card checkout/)).toBeNull();
  expect(checkout).not.toHaveBeenCalled();
  expect(work.run).not.toHaveBeenCalled();
});

it('does not offer checkout for a photo-only draft that cannot produce takes', async () => {
  const job = {
    id: 'plain',
    presetId: 'video-editor',
    status: 'draft',
    name: 'Still tour',
    media: [],
    config: {
      timeline: { variants: [{ name: 'Still photos', clips: [{ mediaId: 'file:12' }] }] },
    },
  } as unknown as V4Workspace;
  vi.spyOn(work, 'get').mockResolvedValue(job);
  const price = vi.spyOn(video, 'price');
  open(true, [{ ...job, mediaCount: 1 }]);
  fireEvent.click(await screen.findByText(/Still tour/));
  await screen.findByText(/To create new takes/);
  expect(screen.queryByText('Check total')).toBeNull();
  expect(price).not.toHaveBeenCalled();
  expect(work.run).not.toHaveBeenCalled();
});

it('does not attempt a generation when the video worker is disabled', async () => {
  open(false);
  expect(await screen.findByText(/AI video creation is unavailable/)).toBeTruthy();
  expect(screen.queryByText(/Review video order/)).toBeNull();
  expect(work.run).not.toHaveBeenCalled();
});

it('requires an explicit video checkout after validation and returns only stable approved clip IDs', async () => {
  const timeline = takeTimeline([{ mediaId: 'file:12', motion: 'Push toward the door' }]);
  const clip = timeline.variants[0].clips[0];
  const job = {
    status: 'draft',
    id: 'job',
    name: 'Studio take',
    media: [{ id: 'file:12' }],
    config: { timeline },
  } as V4Workspace;
  const price = {
    required: true,
    available: true,
    pricing: { totalPriceCents: 2600 },
    credits: { available: true, availableCents: 6000 },
    card: { available: true },
  } as VideoPrice;
  const onClips = open();
  vi.spyOn(video, 'validateTimeline').mockResolvedValue(timeline);
  vi.spyOn(video, 'price').mockResolvedValue(price);
  vi.spyOn(work, 'create').mockResolvedValue(job);
  vi.mocked(work.run).mockResolvedValue({
    ...job,
    status: 'completed',
    videoFiles: { clips: { [clip.id]: 'https://invalid.example/private' }, renders: {} },
  });
  fireEvent.click(await screen.findByText(/Choose photos/));
  fireEvent.click(screen.getByText('Home photo'));
  fireEvent.click(screen.getByText(/Review video order/));
  const confirm = await screen.findByText(/Use editing credit/);
  expect(confirm.textContent).toContain('$26.00');
  expect(video.validateTimeline).toHaveBeenCalledWith(
    expect.objectContaining({ version: 2, format: 'portrait' }),
    ['file:12'],
  );
  expect(work.run).not.toHaveBeenCalled();
  fireEvent.click(confirm);
  await waitFor(() => expect(work.run).toHaveBeenCalledTimes(1));
  expect(work.run).toHaveBeenCalledWith('job', 'generate', {
    billing: { funding: 'credits', expectedCents: 2600 },
  });
  expect(onClips).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByText(/Use take 1/));
  expect(onClips).toHaveBeenCalledWith(0, [
    { kind: 'generated', id: clip.id, workspace: 'job', name: 'Studio take · 1', duration: 5 },
  ]);
});

it('only uploads an authorized portrait at review and never silently loses it from the order', async () => {
  const onClips = vi.fn();
  vi.spyOn(work, 'list').mockResolvedValue([]);
  vi.spyOn(video, 'catalog').mockResolvedValue({ creation: { enabled: true }, effects: [] } as VideoCatalog);
  vi.spyOn(work, 'run');
  vi.spyOn(work, 'create');
  const check = vi.fn(() => new AbortController().signal);
  const upload = vi
    .spyOn(studio, 'upload')
    .mockResolvedValue({ id: 'owned-photo', mime: 'image/jpeg', name: 'host.jpg' });
  const validate = vi.spyOn(video, 'validateTimeline').mockImplementation(async (t) => {
    const clean = JSON.parse(JSON.stringify(t));
    delete clean.variants[0].clips[0].effect.presenter;
    return clean;
  });
  const revoke = vi.fn();
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ width: 500, height: 700, close: vi.fn() })),
  );
  const create = URL.createObjectURL,
    remove = URL.revokeObjectURL;
  URL.createObjectURL = () => 'blob:portrait-test';
  URL.revokeObjectURL = revoke;
  try {
    render(
      <Takes
        recipe={verticalById.get(1001).recipe}
        index={0}
        check={check}
        close={() => {}}
        onClips={onClips}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Switch to separately priced clips' }));
    expect(screen.getByRole('button', { name: 'Only scene 1 · 5s' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Female' }));
    fireEvent.change(screen.getByLabelText('Wardrobe'), { target: { value: 'Linen' } });
    expect((screen.getByLabelText('Wardrobe') as HTMLSelectElement).value).toBe('Linen');
    fireEvent.click(screen.getByRole('button', { name: 'My photo' }));
    const file = new File(['photo'], 'host.jpg', { type: 'image/jpeg' });
    fireEvent.change(screen.getByLabelText('Presenter photo'), { target: { files: [file] } });
    await screen.findByText('host.jpg');
    fireEvent.click(screen.getByText(/Choose photos/));
    fireEvent.click(screen.getByText('Home photo'));
    const review = screen.getByRole('button', { name: 'Review video order' });
    expect((review as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox'));
    expect(upload).not.toHaveBeenCalled();
    fireEvent.click(review);
    expect(await screen.findByText(/server could not confirm/)).toBeTruthy();
    expect(upload).toHaveBeenCalledTimes(1);
    expect(validate.mock.calls[0][0].variants[0].clips[0].effect).toMatchObject({
      presenter: { mode: 'portrait', assetId: 'owned-photo', consent: true },
    });
    expect(work.create).not.toHaveBeenCalled();
    expect(work.run).not.toHaveBeenCalled();
    cleanup();
    expect(revoke).toHaveBeenCalled();
  } finally {
    URL.createObjectURL = create;
    URL.revokeObjectURL = remove;
    vi.unstubAllGlobals();
  }
});

it('preserves reordered shoot photos and male presenter settings through review in the shared picker', async () => {
  const recipe = verticalById.get(1001).recipe;
  const chosen = recipe.shots.map((_, i) => ({
    id: 'file:' + (42 + i),
    fileId: 42 + i,
    shootId: 5,
    name: 'Listing ' + i,
    thumbnail: '',
    url: '',
  }));
  const openMedia = vi.fn((options: OpenMediaOptions) => options.onApply(chosen));
  vi.spyOn(work, 'list').mockResolvedValue([]);
  vi.spyOn(video, 'catalog').mockResolvedValue({ creation: { enabled: true }, effects: [] } as VideoCatalog);
  const run = vi.spyOn(work, 'run');
  const create = vi.spyOn(work, 'create');
  const validate = vi.spyOn(video, 'validateTimeline').mockImplementation(async (timeline) => {
    const result = JSON.parse(JSON.stringify(timeline));
    delete result.variants[0].clips[1].effect.presenter.wardrobe;
    return result;
  });
  const signal = new AbortController().signal;
  render(
    <MediaContext.Provider
      value={{ provided: true, selection: [], clearMedia() {}, openMedia, restoring: false }}
    >
      <Takes recipe={recipe} index={0} check={() => signal} close={() => {}} onClips={vi.fn()} />
    </MediaContext.Provider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Switch to separately priced clips' }));
  fireEvent.click(screen.getByRole('button', { name: 'All ' + recipe.shots.length + ' shots' }));
  fireEvent.click(screen.getByRole('button', { name: 'Male' }));
  fireEvent.change(screen.getByLabelText('Wardrobe'), { target: { value: 'Smart casual' } });
  fireEvent.click(screen.getByText(/Choose photos/));
  const later = await screen.findByRole('button', { name: 'Move photo 1 later' });
  expect(openMedia).toHaveBeenCalledWith(expect.objectContaining({ min: chosen.length, max: chosen.length }));
  await waitFor(() => expect((later as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(later);
  fireEvent.click(screen.getByRole('button', { name: 'Review video order' }));
  await screen.findByText(/server could not confirm/);
  expect(create).not.toHaveBeenCalled();
  const [timeline, ids] = validate.mock.calls[0];
  expect(ids.slice(0, 2)).toEqual(['file:43', 'file:42']);
  expect(timeline.variants[0].clips.map((c) => c.mediaId)).toEqual(ids);
  for (const c of timeline.variants[0].clips)
    expect(c.effect).toMatchObject({ presenter: { mode: 'male', wardrobe: 'Smart casual' } });
  expect(run).not.toHaveBeenCalled();
});

it('rejects an unexpected presenter on a host-free shot before creating a workspace', async () => {
  const create = vi.spyOn(work, 'create');
  vi.spyOn(video, 'validateTimeline').mockImplementation(async (timeline) => {
    const altered = structuredClone(timeline);
    altered.variants[0].clips[0].effect = { prompt: 'Room tour', presenter: { mode: 'male' } };
    return { ...altered, version: 2 as const };
  });
  open();
  fireEvent.click(await screen.findByRole('button', { name: 'No host' }));
  fireEvent.click(screen.getByText(/Choose photos/));
  fireEvent.click(screen.getByText('Home photo'));
  fireEvent.click(screen.getByRole('button', { name: 'Review video order' }));
  await screen.findByText(/server could not confirm/);
  expect(create).not.toHaveBeenCalled();
  expect(work.run).not.toHaveBeenCalled();
});
