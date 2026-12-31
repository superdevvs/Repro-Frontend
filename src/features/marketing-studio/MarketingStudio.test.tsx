import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import MarketingStudio from './MarketingStudio';
import SocialStudio from './social/SocialStudio';
import { studio } from './social/studioApi';
import { loadLibrary } from './printStore';
import { blankBrand } from './printModel';

const session = vi.hoisted(() => ({
  user: { id: '7', name: 'Alex', isActive: true },
  role: 'client',
  isImpersonating: false,
}));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => session }));
vi.mock('@/services/api', () => ({ apiClient: {} }));
vi.mock('./printStore', () => ({ loadLibrary: vi.fn(), PrintConflict: class extends Error {} }));
vi.mock('./PrintPreview', () => ({ PrintPreview: () => null }));

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  session.role = 'client';
  session.user.isActive = true;
  session.isImpersonating = false;
  vi.spyOn(studio, 'posts').mockResolvedValue([]);
  vi.spyOn(studio, 'designs').mockResolvedValue([]);
  vi.spyOn(studio, 'listings').mockResolvedValue({ listings: [], hasMore: false });
  vi.mocked(loadLibrary).mockResolvedValue({ brand: blankBrand, projects: [] });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

function openStudio(path: string) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/marketing-studio/social/*" element={<SocialStudio />} />
          <Route path="/marketing-studio/print" element={<MarketingStudio />} />
          <Route path="/dashboard" element={<p>Dashboard</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function checkSocialLanding() {
  expect(await screen.findByRole('region', { name: 'Cinema feed' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Studio', pressed: false }));
  expect(await screen.findByRole('heading', { name: 'Create a post' })).toBeInTheDocument();
}

it('releases the dashboard loader on a Print Studio storage failure', async () => {
  vi.mocked(loadLibrary).mockRejectedValueOnce(new Error('unavailable'));
  openStudio('/marketing-studio/print');
  expect(document.querySelector('[data-app-preloader]')).toBeInTheDocument();
  expect(await screen.findByText(/Enable site storage/)).toBeVisible();
  expect(document.querySelector('[data-app-preloader]')).toBeNull();
});

it('switches between the existing social calendar and local print projects', async () => {
  openStudio('/marketing-studio/social/calendar');
  const link = (name: string) =>
    within(screen.getByRole('navigation', { name: 'Marketing Studio' })).getByRole('link', { name });
  expect(link('Social Media Studio')).toHaveAttribute('aria-current', 'page');
  expect(loadLibrary).not.toHaveBeenCalled();
  fireEvent.click(link('Print Studio'));
  expect(await screen.findByText(/Saved on this device/)).toBeInTheDocument();
  expect(document.querySelector('[data-app-preloader]')).toBeNull();
  expect(loadLibrary).toHaveBeenCalledWith('7');
  expect(link('Print Studio')).toHaveAttribute('aria-current', 'page');
  fireEvent.click(link('Social Media Studio'));
  await checkSocialLanding();
});

it.each([
  ['admin', true, true],
  ['superadmin', false, false],
  ['salesRep', true, true],
  ['rep', false, false],
  ['client', true, true],
  ['client', false, false],
] as const)('keeps print libraries closed for %s (impersonating %s, active %s)', async (role, impersonating, active) => {
  session.role = role;
  session.isImpersonating = impersonating;
  session.user.isActive = active;
  openStudio('/marketing-studio/print');
  expect(await screen.findByText('Dashboard')).toBeInTheDocument();
  expect(loadLibrary).not.toHaveBeenCalled();
  expect(studio.posts).not.toHaveBeenCalled();
});

it.each(['salesRep', 'representative', 'rep'])('allows primary %s to use print and social without staff insights', async role => {
  session.role = role;
  openStudio('/marketing-studio/print');
  expect(await screen.findByText(/Saved on this device/)).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Insights' })).toBeNull();
  expect(screen.getByRole('link', { name: 'Listings' })).toHaveAttribute('href', '/marketing-studio/listing');
  fireEvent.click(screen.getByRole('link', { name: 'Social Media Studio' }));
  await checkSocialLanding();
});

it.each(['admin','superadmin','editing_manager'])('allows %s to use print and social with insights and listing navigation', async role => {
  session.role = role;
  openStudio('/marketing-studio/print');
  expect(await screen.findByText(/Saved on this device/)).toBeInTheDocument();
  expect(screen.getByRole('link', {name:'Insights'})).toHaveAttribute('href','/marketing-studio/insights');
  expect(screen.getByRole('link', {name:'Listings'})).toHaveAttribute('href','/marketing-studio/listing');
  fireEvent.click(screen.getByRole('link', {name: 'Social Media Studio'}));
  await checkSocialLanding();
});
