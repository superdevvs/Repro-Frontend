import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import fixtures from '@/components/listing-studio/client/studioFixtures.test-data.json';
import { LISTING_STUDIO_CLIENT_PATH } from '@/config/listingStudio';
import ListingStudioClient from './ListingStudioClient';

const session = vi.hoisted(() => ({
  mobile: false, impersonating: true, originalRole: 'superadmin',
  account: vi.fn(), catalog: vi.fn(), openMedia: vi.fn(), listing: vi.fn(),
}));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({
  user: { id: '42', role: 'client' }, originalUser: { id: '9', role: session.originalRole },
  isAuthenticated: true, isImpersonating: session.impersonating,
}) }));
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => session.mobile }));
vi.mock('@/hooks/use-media-query', () => ({ useMediaQuery: () => session.mobile }));
vi.mock('@/hooks/usePermission', () => ({ usePermission: () => ({ can: () => true }) }));
vi.mock('@/features/marketing-studio/media', () => ({ useStudioMedia: () => ({ selection: [], openMedia: session.openMedia }) }));
vi.mock('@/features/marketing-studio/social/studioApi', () => ({ studio: { listing: session.listing } }));
vi.mock('@/features/marketing-studio/StudioSwitcher', () => ({
  StudioSwitcher: ({ compact }: { compact: boolean }) => compact && <nav aria-label="Compact switcher" />,
}));
vi.mock('@/services/listingStudioClientService', () => ({ listingStudioClient: {
  account: session.account, catalog: session.catalog,
  transactions: async () => ({ transactions: [], pagination: { hasMore: false } }),
  orders: async () => ({ orders: [], pagination: { hasMore: false } }),
} }));
vi.mock('@/services/listingStudioTrials', () => ({
  getListingStudioTrials: async () => [{
    id: '1', service: 'staging', status: 'completed', downloadAvailable: true, createdAt: '2026-12-29T00:00:00Z',
  }],
}));

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
function open(query = '') {
  return render(<QueryClientProvider client={client}>
    <MemoryRouter initialEntries={[LISTING_STUDIO_CLIENT_PATH + query]}><ListingStudioClient /></MemoryRouter>
  </QueryClientProvider>);
}
beforeEach(() => {
  vi.clearAllMocks();
  session.mobile = false;
  session.originalRole = 'superadmin';
  session.impersonating = true;
  session.account.mockImplementation(async () => ({
    ...fixtures.account, readOnly: session.impersonating, generationCredits: { sharedRemaining: 37 },
  }));
  session.catalog.mockResolvedValue(fixtures.catalog);
});
afterEach(() => { cleanup(); client.clear(); vi.restoreAllMocks(); });

it('keeps the connection status visible while initial requests are paused offline', () => {
  onlineManager.setOnline(false);
  try {
    const { container, unmount } = open();
    expect(screen.getByText(/Waiting for your connection/)).toBeVisible();
    expect(container.querySelector('[data-app-preloader]')).toBeNull();
    unmount();
  } finally {
    onlineManager.setOnline(true);
  }
});

it('exposes a retry immediately when either initial request fails', async () => {
  session.account.mockImplementationOnce(() => new Promise(() => {}));
  session.catalog.mockRejectedValueOnce(new Error('offline'));
  const { container } = open();
  expect(container.querySelector('[data-app-preloader]')).toBeInTheDocument();
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeVisible();
  expect(container.querySelector('[data-app-preloader]')).toBeNull();
});

it('shows the compact mobile gallery with comparisons and no editing actions in client preview', async () => {
  session.mobile = true;
  const { container } = open();
  expect(container.querySelector('[data-app-preloader]')).toBeInTheDocument();
  expect(await screen.findByRole('heading', { name: 'Listing Studio' })).toBeVisible();
  expect(container.querySelector('[data-app-preloader]')).toBeNull();
  expect(screen.getByRole('navigation', { name: 'Compact switcher' })).toBeVisible();
  expect(screen.getByText('37 generation credits')).toBeVisible();
  expect(screen.getAllByRole('slider')).toHaveLength(12);
  expect(screen.getByRole('button', { name: 'Edit with Robbie' })).toBeDisabled();
  expect(screen.queryByRole('button', { name: /New edit|Bookmark|Upload|My shoots|Saved/ })).toBeNull();
  expect(screen.queryByRole('option', { name: 'Saved' })).toBeNull();
  fireEvent.change(screen.getByLabelText('Photo idea category'), { target: { value: 'Exterior' } });
  fireEvent.click(screen.getByRole('button', { name: 'Search ideas' }));
  fireEvent.change(screen.getByLabelText('Search photo ideas'), { target: { value: 'twilight dusk' } });
  expect(screen.getAllByRole('slider')).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: /^Twilight/ }));
  expect(screen.getByRole('dialog')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'After' }));
  expect(screen.getByRole('slider')).toHaveAttribute('aria-valuenow', '0');
  expect(screen.queryByRole('button', { name: /Try/ })).toBeNull();
  expect(session.openMedia).not.toHaveBeenCalled();
});

it.each(['?tab=new&edit=1&checkout=returned', '?tab=listing&listing=lTest&file=1&preset=holiday&output=video'])(
  'ignores editing links and keeps client media, drafts and bookmarks untouched for %s', async query => {
    const read = vi.spyOn(Storage.prototype, 'getItem');
    const write = vi.spyOn(Storage.prototype, 'setItem');
    const remove = vi.spyOn(Storage.prototype, 'removeItem');
    open(query);
    expect(await screen.findByRole('heading', { name: 'Listing Studio' })).toBeVisible();
    expect(screen.getByLabelText('Describe your edit')).toBeDisabled();
    expect(screen.getByLabelText('Review your edit')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Saved' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Seasonal' }));
    expect(screen.getAllByRole('article').length).toBeGreaterThan(0);
    expect(session.listing).not.toHaveBeenCalled();
    expect(session.openMedia).not.toHaveBeenCalled();
    expect(client.getQueryData(['studio-client', 'preview:9:42', 'account'])).toMatchObject({ readOnly: true });
    const calls = [...read.mock.calls, ...write.mock.calls, ...remove.mock.calls];
    expect(calls.filter(([key]) => /listing-ideas|studio/i.test(key))).toEqual([]);
  });

it('keeps read-only edit history and billing accessible and returns to the gallery', async () => {
  const user = userEvent.setup();
  open();
  await user.click(await screen.findByRole('link', { name: 'My edits' }));
  expect(await screen.findByText('No edits saved yet.')).toBeVisible();
  expect(await screen.findByText(/^completed · /i)).toBeVisible();
  expect(screen.queryByRole('button', { name: /Download|Team revision|New edit/ })).toBeNull();
  await user.click(screen.getByRole('tab', { name: 'Studio home' }));
  await user.click(await screen.findByRole('link', { name: 'Credits & plans' }));
  expect(await screen.findByRole('heading', { name: 'Credits and plans' })).toBeVisible();
  expect(screen.getByText('37 generation credits')).toBeVisible();
  expect(screen.queryByRole('button', { name: /Manage billing|Start an edit|Subscribe|Checkout/ })).toBeNull();
});

it('rejects an unauthorized impersonator before loading client data', () => {
  session.originalRole = 'admin';
  open();
  expect(screen.getByText(/Use your own client account/)).toBeVisible();
  expect(session.account).not.toHaveBeenCalled();
  expect(session.catalog).not.toHaveBeenCalled();
});

it('keeps direct client editing and bookmarks enabled', async () => {
  session.impersonating = false;
  open();
  expect(await screen.findByRole('button', { name: 'New edit' })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'Bookmark Twilight' })).toBeEnabled();
  expect(screen.getByLabelText('Describe your edit')).toBeEnabled();
  const first = within(screen.getByRole('article', { name: 'Twilight · Day to dusk' }));
  fireEvent.click(first.getByRole('button', { name: /^Twilight/ }));
  expect(session.openMedia).toHaveBeenCalledOnce();
});
