import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { StudioHome } from './StudioHome';
import { studio, type Listing } from './social/studioApi';
import { mediaShoots } from './media/mediaApi';
import { projectApi } from './studioProject';
import { loadLibrary } from './printStore';
import { blankBrand } from './printModel';

const media = vi.hoisted(() => ({ selection: [], clearMedia: vi.fn(), openMedia: vi.fn() }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ role: 'client' }) }));
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => false }));
vi.mock('./media', () => ({ useStudioMedia: () => media }));
vi.mock('./StudioSwitcher', () => ({ StudioSwitcher: () => null }));
vi.mock('./printStore', () => ({ loadLibrary: vi.fn() }));
vi.mock('./PrintPreview', () => ({ PrintPreview: () => null }));
vi.mock('@/services/api', () => ({ apiClient: {} }));
vi.mock('./media/mediaApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./media/mediaApi')>()),
  mediaShoots: vi.fn(),
}));

const one: Listing = {
  id: 'one',
  shootId: 1,
  address: 'First property',
  city: 'Richmond',
  state: 'VA',
  zip: '',
  assetCount: 3,
  coverId: 'a',
  assets: ['a', 'b', 'c'].map((id, index) => ({ id, name: id, mime: 'image/jpeg', fileId: index + 1 })),
};
const two = { ...one, id: 'two', shootId: 2, address: 'Second property' };

beforeEach(() => {
  vi.spyOn(studio, 'listings').mockResolvedValue({ listings: [one, two], hasMore: false });
  vi.spyOn(studio, 'listing').mockResolvedValue(one);
  vi.spyOn(studio, 'designs').mockResolvedValue([]);
  vi.spyOn(studio, 'asset').mockRejectedValue(new Error('no originals'));
  vi.spyOn(projectApi, 'list').mockResolvedValue({
    projects: [
      {
        project_id: 'tour',
        title: 'My saved Reel',
        mode: 'draft',
        format: 'reel',
        version: 1,
        updated_at: '2026-10-01T00:00:00Z',
      },
    ],
    has_more: false,
  });
  vi.mocked(loadLibrary).mockResolvedValue({ projects: [], brand: blankBrand });
  vi.mocked(mediaShoots).mockResolvedValue({
    listings: [
      { ...one, shootId: 1, assets: one.assets.map((a) => ({ ...a, preview: '/preview/' + a.id })) },
    ],
    hasMore: false,
  });
});
function openHome() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/marketing-studio']}>
        <StudioHome scope="test" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});
it('keeps Home usable while loading the designs region', async () => {
  const { container } = openHome();
  const loader = screen.getByRole('status', { name: 'Loading your designs' });
  expect(loader.querySelector('.page-loading-logo')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Search designs' })).toBeVisible();
  expect(container.querySelector('[data-app-preloader]')).toBeNull();
  await screen.findByRole('link', { name: /My saved Reel/ });
  expect(loader).not.toBeInTheDocument();
});
it('uses the current listing and released previews, with direct gallery links', async () => {
  openHome();
  await screen.findByRole('heading', { name: one.address });
  expect(screen.getByRole('button', { name: one.address })).toBeVisible();
  expect(screen.getByRole('link', { name: 'Reels' })).toHaveAttribute(
    'href',
    '/marketing-studio/social?format=vertical-videos&listing=one',
  );
  expect(screen.getByRole('link', { name: 'Carousel' })).toHaveAttribute(
    'href',
    '/marketing-studio/social?format=carousel&listing=one',
  );
  expect(screen.getByRole('link', { name: 'View photos' })).toHaveAttribute(
    'href',
    '/marketing-studio/listing?listing=one',
  );
  await screen.findByRole('link', { name: /My saved Reel/ });
  expect(mediaShoots).toHaveBeenCalledWith({ shoots: [1] }, expect.anything());
  await waitFor(() => expect(document.querySelectorAll('img[src^="/preview/"]').length).toBeGreaterThanOrEqual(3));
  expect(studio.asset).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Change listing' }));
  fireEvent.click(await screen.findByRole('button', { name: /Second property/ }));
  expect(screen.getByRole('link', { name: 'Reels' })).toHaveAttribute(
    'href',
    '/marketing-studio/social?format=vertical-videos&listing=two',
  );
});
it('preserves all formats, project search and the path back to Home', async () => {
  openHome();
  const saved = await screen.findByRole('link', { name: /My saved Reel/ });
  expect(saved).toHaveAttribute('href', '/marketing-studio/reel/tour');
  fireEvent.click(screen.getByRole('button', { name: 'Search designs' }));
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'not a match' } });
  expect(screen.getByText('No matches on this page.')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Close search' }));
  fireEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: 'My designs' }));
  expect(screen.queryByRole('link', { name: 'Photo' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Studio home' }));
  fireEvent.click(screen.getByRole('button', { name: 'All formats' }));
  expect(
    within(await screen.findByRole('dialog')).getByRole('link', { name: /Property book/ }),
  ).toHaveAttribute('href', '/marketing-studio/book?listing=one');
});
