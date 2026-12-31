import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ListingGallery } from './ListingGallery';

const session = vi.hoisted(() => ({
  role: 'admin',
  selection: [{ id: 'one', listingId: 'lTest', shootId: 18, fileId: 1, thumbnail: '/one.jpg', address: '18 Oak Street' }],
  files: [{ id: '1', filename: 'Front', is_client_hidden: false }, { id: '2', filename: 'Private', is_client_hidden: true }],
  openMedia: vi.fn(),
}));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: { role: session.role } }) }));
vi.mock('./RepGenerationBalance', () => ({ RepGenerationBalance: () => null }));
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
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); session.openMedia.mockClear(); session.role = 'admin'; });
afterEach(() => { cleanup(); client.clear(); vi.unstubAllGlobals(); });

it.each(['admin', 'salesRep'])('lets %s open a listing preset on a selected released photo', async role => {
  session.role = role;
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

it('opens the account’s saved photo ideas directly and lets the user return to Explore', () => {
  localStorage.setItem('listing-ideas:44:admin', JSON.stringify(['twilight']));
  localStorage.setItem('listing-ideas:44:rep', JSON.stringify(['green-grass']));
  renderGallery('/marketing-studio/listing?saved=1');
  expect(screen.getByRole('button', { name: 'Bookmark Twilight' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.queryByRole('button', { name: 'Bookmark Green grass' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Explore' }));
  expect(screen.getByRole('button', { name: 'Bookmark Green grass' })).toBeVisible();
});

it.each(['admin', 'rep'])('blocks %s from opening a hidden file via a previously saved listing link', async role => {
  session.role = role;
  renderGallery('/?listing=lTest&file=2&preset=twilight');
  expect(await screen.findByText(/This photo is unavailable/)).toBeVisible();
  expect(screen.queryByText('Preview twilight')).toBeNull();
});

it('renders twelve comparisons with independent sliders, saves individual ideas and opens a larger preview', () => {
  renderGallery();
  const sliders = screen.getAllByRole('slider');
  expect(sliders).toHaveLength(12);
  const otherValue = sliders[1].getAttribute('aria-valuenow');
  fireEvent.keyDown(sliders[0], { key: 'End' });
  expect(sliders[0]).toHaveAttribute('aria-valuenow', '100');
  fireEvent.keyDown(sliders[0], { key: 'Home' });
  expect(sliders[0]).toHaveAttribute('aria-valuenow', '0');
  expect(sliders[1]).toHaveAttribute('aria-valuenow', otherValue);
  fireEvent.click(screen.getByRole('button', { name: 'Bookmark Virtual staging · Bedroom' }));
  fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
  expect(screen.getAllByRole('slider')).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Compare Virtual staging · Bedroom' }));
  expect(screen.getByRole('dialog')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'After' }));
  expect(screen.getByRole('slider')).toHaveAttribute('aria-valuenow', '0');
  expect(session.openMedia).not.toHaveBeenCalled();
});

it('preserves a scoped edit draft across closing and reopening, and requires an explicit preset review', async () => {
  const first = renderGallery();
  const request = 'Please change the sky to a clear sky';
  fireEvent.change(screen.getByLabelText('Describe your edit'), { target: { value: request } });
  fireEvent.click(screen.getByRole('button', { name: 'Review your edit' }));
  expect(screen.getByLabelText('Edit request')).toHaveValue(request);
  expect(screen.getByLabelText('Photo edit')).toHaveValue('sky-replacement');
  expect(screen.queryByText('Preview sky-replacement')).toBeNull();
  expect(screen.queryByText('Open request in photo editor')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(screen.getByLabelText('Describe your edit')).toHaveValue(request);
  first.unmount();
  renderGallery();
  expect(screen.getByLabelText('Describe your edit')).toHaveValue(request);
  fireEvent.click(screen.getByRole('button', { name: 'Review your edit' }));
  fireEvent.click(screen.getByRole('button', { name: 'Review sky replacement settings' }));
  expect(await screen.findByText('Preview sky-replacement')).toBeVisible();
});

it('opens a mobile Robbie draft for review without submitting an edit and restores it after closing', async () => {
  vi.stubGlobal('matchMedia', () => ({
    matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  const a = renderGallery();
  const dashboard = screen.getByRole('link', { name: 'Back to dashboard' });
  expect(dashboard).toHaveAttribute('href', '/dashboard');
  expect(dashboard.querySelector('img')).toHaveAttribute('src', '/REPRO-HQ-icon.png');
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  const request = 'Warm golden hour';
  expect(screen.queryByRole('textbox', { name: 'Describe your edit' })).toBeNull();
  press('Edit with Robbie');
  fireEvent.change(screen.getByRole('textbox', { name: 'Describe your edit' }), { target: { value: request } });
  press('Review your edit');
  expect(await screen.findByRole('dialog')).toBeVisible();
  expect(screen.getByLabelText('Photo edit')).toHaveValue('golden-hour');
  expect(screen.queryByText('Preview golden-hour')).toBeNull();
  press('Close');
  a.unmount();
  renderGallery();
  press('Edit with Robbie');
  expect(screen.getByRole('textbox', { name: 'Describe your edit' })).toHaveValue(request);
});
