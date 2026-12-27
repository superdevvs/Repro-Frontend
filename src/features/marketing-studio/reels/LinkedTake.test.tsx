// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate, type NavigateFunction } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { V4Media, V4Workspace } from '@/components/studio/v4/types';
import type { VideoCatalog } from '@/features/studio-video/types';
import { studioVideoService as video } from '@/features/studio-video/studioVideoService';
import { studioWorkspaceService as work } from '@/services/studioWorkspaceService';
import { studio, type Listing } from '../social/studioApi';
import { projectApi } from '../studioProject';
import MarketingStudio from '../MarketingStudio';
// Resolve the lazy editor module before Testing Library starts its DOM query timers.
import './ReelEditor';
import { recoveryKey, writeRecovery } from './reelRecovery';
import { continuousTimeline } from './continuous';
import { previewFilms, verticalById } from './verticals';

const session = vi.hoisted(() => ({
  user: { id: 7, role: 'editing_manager', isActive: true },
  isImpersonating: false,
}));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => session }));
vi.mock('@/services/api', () => ({ apiClient: {} }));
vi.mock('@/components/studio/v4/MediaPicker', () => ({ MediaPicker: () => null }));
vi.mock('@/components/studio/v4/StudioImage', () => ({ StudioImage: () => null }));
vi.mock('../social/useStudioSession', () => {
  const check = () => new AbortController().signal;
  const run = (fn: () => Promise<unknown>) => fn();
  return { useStudioSession: () => ({ run, check, expired: false }) };
});
vi.mock('./motion', () => ({
  createMotion: () => ({ ready: vi.fn(async () => true), draw: vi.fn(), stop: vi.fn(), dispose: vi.fn() }),
}));
vi.mock('./sound', () => ({ createScore: () => ({ stop: vi.fn(), dispose: vi.fn() }) }));

const id = 'fdc86459-0191-42ce-a3fb-6719f0e70d86';
const operation = 'bae09d0c-85b0-4d61-9f0e-10696c8acf11';
const project = 'eca0c99a-5c61-4761-a1ab-8f1504393c9b';
const link = '/marketing-studio/reel?take=' + id + '&operation=' + operation + '&attempt=1';
const listing = { id: '18 lane & park', address: '18 Lane' } as Listing;
const film = previewFilms(1003)[0].sha256;

function order(template = 1003): V4Workspace {
  const recipe = verticalById.get(template).recipe;
  const media = recipe.shots.map((_, i) => ({ id: 'file:' + i, name: 'Photo' + i, shootId: 7 }) as V4Media);
  if (recipe.loop) media[media.length - 1] = media[0];
  const timeline = continuousTimeline(
    recipe,
    media,
    media.map((m) => 'Track ' + m.name),
  );
  const clip = timeline.variants[0].clips[0].id;
  return {
    id,
    presetId: 'video-editor',
    status: 'completed',
    operationReceipt: { id: operation, type: 'generate', requestId: null, attempt: 1 },
    name: 'Tour · ' + recipe.name,
    media,
    config: { timeline },
    videoFiles: { clips: { [clip]: '/signed/' + id }, renders: {} },
  } as V4Workspace;
}

function open(path = link) {
  let navigate: NavigateFunction;
  function Entry() {
    navigate = useNavigate();
    return <MarketingStudio />;
  }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/marketing-studio/reel/:projectId?" element={<Entry />} />
          <Route path="/marketing-studio/social" element={<p>Video library</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return (next: string) =>
    act(() => {
      void navigate(next);
    });
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.spyOn(video, 'catalog').mockResolvedValue({
    effects: [],
    creation: { continuousReel: true },
  } as VideoCatalog);
  vi.spyOn(work, 'get').mockResolvedValue(order());
  vi.spyOn(work, 'list').mockResolvedValue([]);
  vi.spyOn(work, 'create');
  vi.spyOn(work, 'run');
  vi.spyOn(video, 'price');
  vi.spyOn(video, 'checkout');
  vi.spyOn(studio, 'listing').mockResolvedValue(listing);
});
afterEach(() => {
  cleanup();
  expect(work.create).not.toHaveBeenCalled();
  expect(work.run).not.toHaveBeenCalled();
  expect(video.price).not.toHaveBeenCalled();
  expect(video.checkout).not.toHaveBeenCalled();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

it('opens only the selected completed order without importing, charging or replacing a recovered draft', async () => {
  const key = recoveryKey('7', undefined, listing.id) + ':template:1003:' + film;
  const draft = { ...verticalById.get(1003).recipe, name: 'Unfinished title' };
  writeRecovery(key, {
    projectId: project,
    version: 0,
    recipe: draft,
    editIds: ['pending'],
    listingId: listing.id,
  });
  open(link + '&template=1003&listing=' + encodeURIComponent(listing.id) + '&film=' + film);
  expect(await screen.findByRole('button', { name: 'Use all 8 scenes' }, { timeout: 5000 })).toBeEnabled();
  expect(screen.getByRole('dialog', { name: 'Studio takes' })).toHaveTextContent('Tour · Milo Gets a Vote');
  expect(document.querySelector('video.rs-tour-playback')).toHaveAttribute('src', '/signed/' + id);
  expect(work.get).toHaveBeenCalledTimes(1);
  expect(work.get).toHaveBeenCalledWith(id);
  expect(work.list).not.toHaveBeenCalled();
  expect(studio.listing).toHaveBeenCalledWith(listing.id);
  expect(JSON.parse(sessionStorage.getItem(key)).recipe.name).toBe(draft.name);
  fireEvent.click(screen.getByRole('button', { name: 'Library' }));
  expect(await screen.findByRole('dialog', { name: 'Save your reel' })).toBeVisible();
});

it('resolves a classic template directly from the saved order even without query context', async () => {
  vi.mocked(work.get).mockResolvedValue(order(0));
  open();
  expect(await screen.findByRole('button', { name: 'Use all 6 scenes' })).toBeVisible();
  expect(screen.getByRole('dialog')).toHaveTextContent('Step inside');
});

it('reopens a failed order inside its saved project and closes to that editor', async () => {
  vi.spyOn(projectApi, 'open').mockResolvedValue({
    project_id: project,
    format: 'reel',
    title: 'Saved Milo',
    mode: 'save',
    updated_at: '2026-12-27T14:00:00Z',
    version: 1,
    document: { recipe: { ...verticalById.get(1003).recipe, name: 'Saved Milo' } },
  });
  vi.mocked(work.get).mockResolvedValue({ ...order(), status: 'failed' });
  open(link.replace('/reel?', '/reel/' + project + '?'));
  expect(await screen.findByText(/Creation failed/)).toBeVisible();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(await screen.findByDisplayValue('Saved Milo')).toBeVisible();
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('ignores a late response after a second notification opens on the same route', async () => {
  let finish: (value: V4Workspace) => void;
  vi.mocked(work.get)
    .mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    )
    .mockResolvedValueOnce({ ...order(0), id: project });
  const navigate = open();
  await waitFor(() => expect(work.get).toHaveBeenCalledWith(id));
  navigate(link.replace(id, project));
  expect(await screen.findByText(/Tour · Step inside/)).toBeVisible();
  await act(async () => finish(order()));
  expect(screen.queryByText(/Tour · Milo/)).toBeNull();
});

it.each(['&take=' + id, '&attempt=0', '&operation=bad', '&start=generate'])(
  'rejects malformed or ambiguous links %s',
  async (suffix) => {
    open(link + suffix);
    expect(await screen.findByRole('alert')).toHaveTextContent('incomplete');
    expect(work.get).not.toHaveBeenCalled();
  },
);

it('recovers a transient failure without displaying an unrelated job or error details', async () => {
  vi.mocked(work.get).mockRejectedValueOnce(new Error('private details'));
  open();
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not open');
  expect(screen.queryByText(/private details/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText(/Tour · Milo/)).toBeVisible();
});

it('opens a later attempt only when the alert names that attempt', async () => {
  const later = order();
  later.operationReceipt.attempt = 2;
  vi.mocked(work.get).mockResolvedValue(later);
  open(link.replace('attempt=1', 'attempt=2'));
  expect(await screen.findByRole('button', { name: 'Use all 8 scenes' })).toBeEnabled();
});

it.each(['preset', 'operation', 'attempt', 'order', 'draft'])(
  'blocks an unrelated %s before mounting the editor',
  async (which) => {
    const changed = order();
    if (which === 'preset') changed.presetId = 'photo';
    if (which === 'operation') changed.operationReceipt.id = project;
    if (which === 'attempt') changed.operationReceipt.attempt = 2;
    if (which === 'order') changed.id = project;
    if (which === 'draft') changed.status = 'draft';
    vi.mocked(work.get).mockResolvedValue(changed);
    open();
    expect(await screen.findByRole('alert')).toHaveTextContent('no longer available');
    expect(video.catalog).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Back to videos' }));
    expect(await screen.findByText('Video library')).toBeVisible();
  },
);

it('refuses to switch to another attempt if the order changes during refresh', async () => {
  const changed = order();
  changed.operationReceipt.attempt = 2;
  vi.mocked(work.get)
    .mockResolvedValueOnce({ ...order(), status: 'generating', progress: 37 })
    .mockResolvedValueOnce(changed);
  open();
  fireEvent.click(await screen.findByRole('button', { name: 'Refresh' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('order has changed');
  expect(screen.queryByRole('button', { name: 'Use all 8 scenes' })).toBeNull();
});
