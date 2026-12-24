import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ListingGallery } from './ListingGallery';

const session = vi.hoisted(() => ({
  selection: [{ id: 'one', listingId: 'lTest', shootId: 18, fileId: 1, thumbnail: '/one.jpg', address: '18 Oak Street' }],
  files: [{ id: '1', filename: 'Front', is_client_hidden: false }, { id: '2', filename: 'Private', is_client_hidden: true }],
  openMedia: vi.fn(),
}));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: { role: 'admin' } }) }));
vi.mock('./media', () => ({ useStudioMedia: () => session }));
vi.mock('@/hooks/useShootFiles', () => ({ useShootFiles: () => ({ data: session.files }) }));
vi.mock('@/components/shoots/tabs/media/mediaPreviewUtils', () => ({ getMediaImageUrl: () => '/photo.jpg' }));
vi.mock('@/components/shoots/tabs/media/MediaViewer', () => ({
  MediaViewer: ({ openAiEdits }: { openAiEdits: string }) => <p>Preview {openAiEdits}</p>,
}));
vi.mock('./social/studioApi', () => ({ studio: {
  listing: async () => ({ shootId: 18, address: '18 Oak Street', assets: [{ fileId: 1, mime: 'image/jpeg' }, { fileId: 2, mime: 'image/jpeg' }] }),
} }));
vi.mock('@/services/lightboxAiEdits', () => ({ editLabels: {
  'green-grass': 'Green grass', 'virtual-staging': 'Virtual staging', twilight: 'Twilight', 'golden-hour': 'Golden hour',
  'extend-vertically': 'Extend vertically', 'sky-replacement': 'Sky replacement', declutter: 'Declutter',
} }));

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const renderGallery = (path = '/') => render(<MemoryRouter initialEntries={[path]}>
  <QueryClientProvider client={client}><ListingGallery scope="44" /></QueryClientProvider>
</MemoryRouter>);
beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); client.clear(); });

it('finds, bookmarks and opens a listing preset on a selected released photo', async () => {
  renderGallery();
  fireEvent.change(screen.getByLabelText('Search photo ideas'), { target: { value: 'empty room' } });
  fireEvent.click(screen.getByRole('button', { name: 'Bookmark Virtual staging' }));
  fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
  expect(screen.queryByRole('button', { name: 'Bookmark Green grass' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /^Virtual staging/ }));
  expect(await screen.findByText('Preview virtual-staging')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Edit Private' })).toBeNull();
});

it('preserves the Christmas weather video deep link and explicit manual review', async () => {
  renderGallery('/?listing=lTest&file=1&preset=holiday&output=video');
  expect(await screen.findByText('Preview holiday-video')).toBeVisible();
});

it('blocks a hidden file even if present in a previously saved listing link', async () => {
  renderGallery('/?listing=lTest&file=2&preset=twilight');
  expect(await screen.findByText(/This photo is unavailable/)).toBeVisible();
  expect(screen.queryByText('Preview twilight')).toBeNull();
});