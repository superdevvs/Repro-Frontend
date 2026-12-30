import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { studioVideoService } from '@/features/studio-video/studioVideoService';
import { StudioMediaProvider } from '../media';
import { templateClips } from '../reels/verticals';
import SocialStudio from './SocialStudio';
import { root } from './studioApi';
import { ideas } from './templateArt';

const auth = vi.hoisted(() => ({
  user: { id: '20', role: 'client', isActive: true },
  originalUser: { id: '1', role: 'superadmin', isActive: true },
  isImpersonating: true,
}));
const request = vi.hoisted(() => vi.fn());
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => auth }));
vi.mock('@/services/api', () => ({ apiClient: { get: request, post: request, put: request, delete: request } }));

function Address() {
  const { pathname, search } = useLocation();
  return <output>{pathname + search}</output>;
}

function open(path = '', mobile = false) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: mobile && query.includes('max-width'),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[root + path]}>
        <StudioMediaProvider>
          <Address />
          <Routes>
            <Route path={root + '/*'} element={<SocialStudio />} />
            <Route path="/dashboard" element={<div>Dashboard</div>} />
          </Routes>
        </StudioMediaProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  auth.originalUser.role = 'superadmin';
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2027-01-02T00:00:00Z'));
  vi.spyOn(Storage.prototype, 'getItem');
  vi.spyOn(Storage.prototype, 'setItem');
  vi.spyOn(Storage.prototype, 'removeItem');
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = vi.fn(() => 'blob:preview');
    static revokeObjectURL = vi.fn();
  });
  vi.spyOn(studioVideoService, 'catalog');
  vi.spyOn(studioVideoService, 'reelPreview').mockResolvedValue(new Blob(['film'], { type: 'video/mp4' }));
});

afterEach(() => {
  cleanup();
  expect(request).not.toHaveBeenCalled();
  expect(studioVideoService.catalog).not.toHaveBeenCalled();
  expect(Storage.prototype.getItem).not.toHaveBeenCalled();
  expect(Storage.prototype.setItem).not.toHaveBeenCalled();
  expect(Storage.prototype.removeItem).not.toHaveBeenCalled();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('shows the mobile Feed, artwork and reviewed videos without authoring or launch signups', async () => {
  vi.setSystemTime(new Date('2026-12-30T00:00:00Z'));
  open('', true);
  expect(screen.getByRole('region', { name: 'Cinema feed' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Edit with Robbie' })).toBeDisabled();
  expect(screen.queryByRole('button', { name: /^(Save|Like|Create)/ })).toBeNull();
  expect(screen.queryByRole('link', { name: 'Open calendar' })).toBeNull();
  press('Watch Reel');
  expect(await screen.findByRole('dialog')).toHaveTextContent('Read-only preview');
  expect(screen.queryByRole('button', { name: /interested|Save Reel/ })).toBeNull();
  expect(studioVideoService.reelPreview).toHaveBeenCalled();
  press('Close Reel');
  press('Preview ' + ideas.find((idea) => idea.id === 'p01')!.pages[0].headline);
  expect(await screen.findByRole('dialog')).toHaveTextContent('Read-only preview using sample photos.');
  expect(screen.queryByRole('button', { name: /Choose photos|Use this template/ })).toBeNull();
});

it('switches to Studio and plays searchable video variants after launch without private data', async () => {
  open();
  expect(screen.getByRole('button', { name: 'Start with Robbie' })).toBeDisabled();
  press('Studio');
  expect(screen.getByRole('region', { name: 'Featured designs' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'This week' })).toBeNull();
  expect(screen.queryByRole('link', { name: /Accounts|Calendar|My designs/ })).toBeNull();
  fireEvent.click(screen.getByRole('link', { name: 'Vertical Videos' }));
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Milo Gets a Vote' } });
  press('Preview Milo Gets a Vote');
  expect(await screen.findByLabelText('Milo Gets a Vote captioned loop')).toBeVisible();
  press('Clean');
  expect(await screen.findByLabelText('Milo Gets a Vote clean loop')).toBeVisible();
  expect(studioVideoService.reelPreview).toHaveBeenCalledWith(1003, templateClips(1003)[1].sha256, expect.any(AbortSignal));
  expect(screen.queryByRole('link', { name: /Remix|Open editor/ })).toBeNull();
  press('Close Reel');
  press('Feed');
  expect(screen.getByRole('region', { name: 'Cinema feed' })).toBeVisible();
});

it.each(['/designs/private', '/accounts', '?create=post&listing=lane', '?view=recent'])(
  'returns private deep link %s to the safe gallery',
  (path) => {
    open(path);
    expect(screen.getByRole('status').textContent).toBe(root);
    expect(screen.getByRole('region', { name: 'Cinema feed' })).toBeVisible();
  },
);

it('rejects impersonation outside the authorized client preview', () => {
  auth.originalUser.role = 'salesrep';
  open();
  expect(screen.getByText('Dashboard')).toBeVisible();
  expect(studioVideoService.reelPreview).not.toHaveBeenCalled();
});
