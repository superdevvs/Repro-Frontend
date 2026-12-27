// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { apiClient } from '@/services/api';
import { studioWorkspaceService as work } from '@/services/studioWorkspaceService';
import type { V4Workspace } from '@/components/studio/v4/types';
import { studioVideoService as video } from '@/features/studio-video/studioVideoService';
import type { VideoCatalog } from '@/features/studio-video/types';
import { verticalById } from './verticals';
import { Takes } from './Takes';

vi.mock('@/services/api', () => ({ apiClient: { put: vi.fn() } }));
vi.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => ({ user: { id: 7, role: 'editing_manager' }, isImpersonating: false }),
}));
vi.mock('@/components/studio/v4/MediaPicker', () => ({ MediaPicker: () => null }));
vi.mock('@/components/studio/v4/StudioImage', () => ({ StudioImage: () => null }));

const id = 'f66e4fbb-bcf6-4df6-acc3-6d5428efa408';
const operation = 'e7cf3d85-fdf5-4d66-9793-7689e96593f4';
const project = '93d4b884-57d2-4487-bc0f-7c2f5e80afee';
const film = 'b'.repeat(64);
const recipe = verticalById.get(1003)!.recipe;
const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => fireEvent.click(button(name));

function order(patch: Partial<V4Workspace> = {}) {
  return {
    id,
    version: 8,
    name: 'Tour · Milo Gets a Vote',
    presetId: 'video-editor',
    status: 'generating',
    progress: 15,
    media: [{ id: 'source' }],
    config: {
      timeline: {
        continuousReel: {
          templateId: 1003,
          title: recipe.name,
          beats: recipe.shots.map((s) => ({ seconds: s.sec })),
        },
        variants: [{ name: 'Reel takes', clips: [{ id: 'clip' }] }],
      },
    },
    operationReceipt: { id: operation, type: 'generate', requestId: 'start', attempt: 2 },
    videoNotificationEnabled: false,
    ...patch,
  } as V4Workspace;
}

function open(job = order()) {
  const signal = new AbortController().signal;
  return render(
    <Takes
      initialOrder={job}
      recipe={recipe}
      check={() => signal}
      listingId="listing-7"
      project={project}
      film={film}
      index={0}
      onClips={vi.fn()}
      close={vi.fn()}
    />,
  );
}

beforeEach(() => {
  vi.spyOn(video, 'catalog').mockResolvedValue({
    effects: [],
    creation: { continuousReel: true },
  } as VideoCatalog);
  vi.spyOn(work, 'get').mockResolvedValue(order());
  vi.spyOn(work, 'run').mockResolvedValue(order({ status: 'cancelled' }));
  vi.mocked(apiClient.put).mockReset();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('opts in for the displayed order and preserves the saved project, source listing and exact film', async () => {
  const saved = order({ version: 9, videoNotificationEnabled: true, progress: 39 });
  vi.mocked(apiClient.put)
    .mockResolvedValueOnce({ data: { data: saved } })
    .mockResolvedValueOnce({ data: { data: order() } });
  const app = open();
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '15');
  expect(apiClient.put).not.toHaveBeenCalled();
  press('Notify me');
  expect(await screen.findByRole('button', { name: 'Alert on' })).toHaveAttribute('aria-pressed', 'true');
  expect(apiClient.put).toHaveBeenCalledWith('/studio/workspaces/' + id + '/video-notification', {
    operationId: operation,
    enabled: true,
    version: 8,
    listing: 'listing-7',
    film,
    project,
    template: 1003,
  });
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '39');
  app.unmount();
  open(saved);
  expect(screen.getByText(/Dashboard alert/)).toBeVisible();
  press('Alert on');
  expect(await screen.findByRole('button', { name: 'Notify me' })).toHaveAttribute('aria-pressed', 'false');
  expect(apiClient.put).toHaveBeenLastCalledWith(
    expect.any(String),
    expect.objectContaining({ enabled: false, version: 9 }),
  );
  expect(work.run).not.toHaveBeenCalled();
});

it('leaves alerts off on a rejected request and refreshes progress without a new order', async () => {
  vi.mocked(apiClient.put).mockRejectedValueOnce({
    response: { status: 409, data: { message: 'Generation changed' } },
  });
  vi.mocked(work.get).mockResolvedValue(order({ progress: 58 }));
  open(order({ progress: null }));
  expect(screen.getByRole('progressbar')).not.toHaveAttribute('aria-valuenow');
  press('Notify me');
  expect(await screen.findByRole('alert')).toHaveTextContent('Generation changed');
  expect(button('Notify me')).toHaveAttribute('aria-pressed', 'false');
  press('Refresh');
  await waitFor(() => expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '58'));
  expect(work.run).not.toHaveBeenCalled();
});

it('does not attach an alert to a different generation returned by a stale response', async () => {
  const other = order({
    operationReceipt: { id: operation, type: 'generate', requestId: 'retry', attempt: 3 },
    videoNotificationEnabled: true,
  });
  vi.mocked(apiClient.put).mockResolvedValueOnce({ data: { data: other } });
  open();
  press('Notify me');
  expect(await screen.findByRole('alert')).toHaveTextContent(/generation has changed/);
  expect(button('Notify me')).toHaveAttribute('aria-pressed', 'false');
});

it('confirms cancellation separately and leaves an opted-in generation alone on Keep going', async () => {
  open(order({ videoNotificationEnabled: true }));
  press('Cancel generation');
  expect(button('Keep going')).toHaveFocus();
  press('Keep going');
  expect(button('Alert on')).toHaveAttribute('aria-pressed', 'true');
  expect(work.run).not.toHaveBeenCalled();
  press('Cancel generation');
  press('Yes, cancel');
  await screen.findByText(/cancelled/);
  expect(work.run).toHaveBeenCalledExactlyOnceWith(id, 'cancel');
  expect(apiClient.put).not.toHaveBeenCalled();
});

it.each([
  order({ generation: { phase: 'payment', total: 1, submitted: 0, completed: 0 } }),
  order({ operationReceipt: null }),
  order({ videoNotificationEnabled: undefined }),
])('keeps alerts hidden for unpaid, legacy and ineligible orders', async (job) => {
  open(job);
  await waitFor(() => expect(video.catalog).toHaveBeenCalled());
  expect(screen.queryByRole('button', { name: 'Notify me' })).toBeNull();
  expect(apiClient.put).not.toHaveBeenCalled();
});
