// @vitest-environment jsdom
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
