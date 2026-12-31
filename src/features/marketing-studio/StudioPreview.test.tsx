import '@testing-library/jest-dom/vitest';
import { lazy } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { canOpenMarketing } from '@/utils/listingStudio';
import MarketingMediaLayout from './MarketingMediaLayout';
import MarketingStudio from './MarketingStudio';

const state = vi.hoisted(() => ({
  actor: { id: '1', role: 'superadmin', isActive: true },
  client: { id: '7', role: 'client', name: 'Preview Client', isActive: true },
  stop: vi.fn(),
  privateAccess: vi.fn(),
  mobile: false,
}));
vi.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: state.client, role: state.client.role, isImpersonating: true,
    originalUser: state.actor, stopImpersonating: state.stop,
  }),
}));
vi.mock('@/components/auth/EmailVerificationNotice', () => ({
  EmailVerificationNotice: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => state.mobile }));
vi.mock('@/services/api', () => ({ apiClient: { get: state.privateAccess, post: state.privateAccess } }));
vi.mock('./printStore', () => ({ loadLibrary: state.privateAccess }));

function open(path = '/marketing-studio', element = <MarketingStudio />) {
  vi.spyOn(Storage.prototype, 'setItem');
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<MarketingMediaLayout />}>
          <Route path="/marketing-studio/:format?/:projectId?" element={element} />
        </Route>
        <Route path="/accounts" element={<p>Accounts</p>} />
        <Route path="/dashboard" element={<p>Dashboard</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  state.actor = { id: '1', role: 'superadmin', isActive: true };
  state.client.isActive = true;
  state.mobile = false;
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it('uses the dashboard loader until the Marketing Studio page module is ready', async () => {
  const Page = lazy(async () => ({ default: () => <h1>Studio ready</h1> }));
  open('/marketing-studio', <Page />);
  expect(document.querySelector('[data-app-preloader]')).toBeInTheDocument();
  expect(await screen.findByText('Studio ready')).toBeVisible();
  expect(document.querySelector('[data-app-preloader]')).toBeNull();
});

it.each([true, false])('opens a browse-only home and exits to Accounts (mobile %s)', mobile => {
  state.mobile = mobile;
  open('/marketing-studio?view=campaign&listing=private&listingStudio=1');
  expect(screen.getByText('Viewing as Preview Client')).toBeVisible();
  expect(screen.getByText('Read-only')).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Choose a studio' })).toBeVisible();
  const nav = within(screen.getByRole('navigation', { name: 'Marketing Studio' }));
  expect(nav.getByRole('link', { name: 'Social Media Studio' })).toHaveAttribute('href', '/marketing-studio/social?view=home');
  expect(nav.getByRole('link', { name: 'Print Studio' })).toHaveAttribute('href', '/marketing-studio/print');
  expect(nav.getByRole('link', { name: 'Listings' })).toHaveAttribute('href', '/marketing-studio/listing');
  expect((mobile ? screen : nav).getByRole('link', { name: /Brand [Kk]it/ })).toHaveAttribute('href', '/marketing-studio/print?tab=Brand+kit');
  if (mobile) expect(screen.getByText('Slides').closest('a')).toHaveAttribute('href', '/marketing-studio/print?tab=Slides');
  expect(screen.queryByText(/Create a campaign|Continue designing/)).toBeNull();
  expect(canOpenMarketing('client', true)).toBe(false);
  expect(state.privateAccess).not.toHaveBeenCalled();
  expect(Storage.prototype.setItem).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: /Exit view/ }));
  expect(state.stop).toHaveBeenCalledOnce();
  expect(screen.getByText('Accounts')).toBeVisible();
});

it.each(['reel?template=1003', 'print/private', 'book/55', 'presentation', 'insights'])(
  'keeps editor and staff links out of preview for %s', async path => {
    open('/marketing-studio/' + path);
    expect(await screen.findByText('Choose a studio')).toBeVisible();
    expect(state.privateAccess).not.toHaveBeenCalled();
  },
);

it.each([{ role: 'salesrep' }, { role: 'admin' }, { id: '7' }, { id: '' }, { isActive: false }])(
  'rejects an unauthorized viewer %j', actor => {
    Object.assign(state.actor, actor);
    open();
    expect(screen.getByText('Dashboard')).toBeVisible();
  },
);

it('rejects an inactive client', () => {
  state.client.isActive = false;
  open();
  expect(screen.getByText('Dashboard')).toBeVisible();
});
