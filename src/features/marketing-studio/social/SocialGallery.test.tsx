import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { StudioShell } from './SocialStudio';
import { studio } from './studioApi';
import type { Post, Saved } from './studioApi';
import type { StudioMediaItem } from '../media';

const picks = vi.hoisted(() => [] as StudioMediaItem[]);
vi.mock('../media', () => ({
  useStudioMedia: () => ({ openMedia: vi.fn(), selection: picks, restoring: false }),
}));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: { id: '7', role: 'client' } }) }));
vi.mock('@/services/api', () => ({ apiClient: {} }));
vi.mock('../reels/VerticalGallery', () => ({ VerticalGallery: () => <h1>Video gallery</h1> }));
afterEach(() => {
  cleanup();
  picks.length = 0;
  vi.restoreAllMocks();
  localStorage.clear();
});

function setup(
  url = '/marketing-studio/social?listing=lane&format=post',
  posts: Post[] = [],
  drafts: Saved[] = [],
) {
  vi.spyOn(studio, 'posts').mockResolvedValue(posts);
  vi.spyOn(studio, 'designs').mockResolvedValue(drafts);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/marketing-studio/social/*" element={<StudioShell scope="7" />} />
          <Route path="/marketing-studio/social/designs/draft" element={<div>Editing draft</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

it('uses one gallery route, retaining the selected listing on all four format tabs', async () => {
  setup();
  for (const name of ['Carousels', 'Stories', 'Vertical Videos']) {
    const link = screen.getByRole('link', { name });
    expect(link.getAttribute('href')).toContain('listing=lane');
    fireEvent.click(link);
    if (name !== 'Vertical Videos')
      expect(screen.getByRole('link', { name }).getAttribute('aria-current')).toBe('page');
  }
  expect(await screen.findByText('Video gallery')).toBeTruthy();
  expect(screen.queryByRole('navigation', { name: 'Social formats' })).toBeNull();
  expect(screen.queryByRole('navigation', { name: 'Marketing Studio' })).toBeNull();
});
it('stores favorites for the current user and creates editable landscape drafts', async () => {
  const create = vi
    .spyOn(studio, 'create')
    .mockResolvedValue({ id: 'draft' } as Awaited<ReturnType<typeof studio.create>>);
  setup();
  fireEvent.change(screen.getByLabelText('Post size'), { target: { value: '1' } });
  fireEvent.click(screen.getByLabelText('Save The Willow Lane Edit'));
  expect(localStorage.getItem('marketing-studio:ideas:7')).toContain('p01');
  fireEvent.click(screen.getByText('Saved'));
  expect(document.querySelectorAll('.sg-card')).toHaveLength(1);
  fireEvent.click(screen.getByText('The Willow Lane Edit'));
  fireEvent.click(await screen.findByText('Use this template'));
  const draft = create.mock.calls[0][0];
  expect(draft.document).toMatchObject({ width: 1360, height: 1080, format: 'image' });
  expect(JSON.stringify(draft.document)).toContain('18 Willow Lane');
  expect(draft.assetIds).toEqual([]);
});
it.each([false, true])('uses the shoot alongside private uploads (second shoot %s)', async (different) => {
  const base = { name: 'Photo', thumbnail: '', url: '' };
  picks.push(
    { ...base, id: 'upload' },
    { ...base, id: 'front', listingId: 'lane' },
    { ...base, id: 'back', listingId: different ? 'road' : 'lane' },
  );
  const create = vi
    .spyOn(studio, 'create')
    .mockResolvedValue({ id: 'draft' } as Awaited<ReturnType<typeof studio.create>>);
  setup();
  fireEvent.click(screen.getByRole('link', { name: 'Carousels' }));
  fireEvent.click(await screen.findByText('Willow Lane, after hours'));
  fireEvent.click(await screen.findByText('Use this template'));
  if (different) {
    expect(await screen.findByText(/one shoot per design/)).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
  } else {
    expect(create.mock.calls[0][0]).toMatchObject({
      listingId: 'lane',
      assetIds: ['upload', 'front', 'back'],
    });
  }
});

it.each([true, false])(
  'previews and saves the selected media without demo facts (shoot %s)',
  async (shoot) => {
    picks.push({
      id: 'front',
      name: 'Front',
      thumbnail: 'blob:thumbnail',
      url: 'blob:private',
      ...(shoot && { listingId: 'shoot-42', address: '8704 Margaret Lane', city: 'Georgetown', state: 'TX' }),
    });
    const create = vi
      .spyOn(studio, 'create')
      .mockResolvedValue({ id: 'draft' } as Awaited<ReturnType<typeof studio.create>>);
    setup();
    fireEvent.click(screen.getByText('The Willow Lane Edit'));
    const heading = (await screen.findByRole('dialog')).querySelector('h2').textContent;
    fireEvent.click(await screen.findByText('Use this template'));
    const draft = create.mock.calls[0][0];
    expect(draft.title).toBe(heading);
    expect(draft.listingId).toBe(shoot ? 'shoot-42' : null);
    expect(draft.assetIds).toEqual(['front']);
    expect(JSON.stringify(draft)).not.toMatch(/Willow Lane|Bethesda|1,285,000|blob:/i);
    expect(JSON.stringify(draft.document)).toContain(shoot ? '8704 Margaret Lane' : 'A closer look');
  },
);

it('shows the current calendar week and real designs and keeps the selected property on video links', async () => {
  const scheduledAt = new Date().toISOString();
  const event = {
    id: 'post',
    title: 'Open house announcement',
    format: 'image',
    status: 'scheduled',
    scheduledAt,
    channel: 'instagram',
    assetIds: [],
  } as Post;
  const cancelled = { ...event, id: 'no', title: 'Canceled promotion', status: 'cancelled' };
  const draft = {
    id: 'draft',
    title: 'First draft',
    document: { automated: true },
    version: 1,
    assetIds: [],
    updatedAt: scheduledAt,
  } as Saved;
  setup('/marketing-studio/social?view=home&listing=lane', [event, cancelled], [draft]);
  expect(screen.getByRole('heading', { name: 'This week' })).toBeTruthy();
  expect((await screen.findByText(event.title)).closest('a')?.getAttribute('href')).toContain(
    '/calendar?date=',
  );
  expect(screen.queryByText(cancelled.title)).toBeNull();
  expect((await screen.findByText('First draft')).closest('a')?.getAttribute('href')).toContain(
    '/designs/draft',
  );
  expect(screen.getByRole('link', { name: /Step inside/ }).getAttribute('href')).toBe(
    '/marketing-studio/social?format=vertical-videos&listing=lane',
  );
  fireEvent.click(screen.getByRole('button', { name: '1 draft to review' }));
  expect(await screen.findByText('Recent designs')).toBeTruthy();
});

it('opens the featured carousel through the existing preview, without posting or saving until confirmed', async () => {
  const create = vi.spyOn(studio, 'create').mockResolvedValue({ id: 'draft' } as Saved);
  const schedule = vi.spyOn(studio, 'schedule');
  setup('/marketing-studio/social');
  fireEvent.click(screen.getByRole('button', { name: /Carousel.*Open house/i }));
  expect(await screen.findByRole('dialog')).toBeTruthy();
  expect(create).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
  fireEvent.click(screen.getByRole('button', { name: 'Use this template' }));
  expect(create.mock.calls[0][0].format).toBe('carousel');
  expect(schedule).not.toHaveBeenCalled();
});
