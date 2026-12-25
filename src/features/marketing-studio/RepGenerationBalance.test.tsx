import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { RepGenerationBalance } from './RepGenerationBalance';
import { apiClient } from '@/services/api';

const auth = vi.hoisted(() => ({
  user: { id: '18', role: 'sales_rep', isActive: true, secondaryRoles: ['salesrep'] },
  isImpersonating: false,
}));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => auth }));
vi.mock('@/services/api', () => ({ apiClient: { get: vi.fn() } }));
const own = { id: 18, role: 'sales_rep', shared_remaining: 0, included_remaining: 0, top_up_remaining: 0,
  resets_at: '2027-01-01T05:00:00Z', monthly_limit: 99, unlimited: false };
const mount = () => render(<QueryClientProvider client={new QueryClient()}><RepGenerationBalance /></QueryClientProvider>);
afterEach(() => {
  cleanup();
  auth.user.role = 'sales_rep';
  auth.user.isActive = true;
  auth.isImpersonating = false;
  vi.resetAllMocks();
});

it('loads only the rep’s own balance, explains exhaustion and displays refreshed extras', async () => {
  vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { data: own } })
    .mockResolvedValueOnce({ data: { data: { ...own, shared_remaining: 1, top_up_remaining: 1 } } });
  mount();
  expect(await screen.findByText('0 photo generations left')).toBeVisible();
  expect(apiClient.get).toHaveBeenCalledWith('/marketing-studio/generation-credits', { signal: expect.any(AbortSignal) });
  expect(screen.getByText(/Ask an admin/)).toBeVisible();
  expect(screen.getByText(/^Resets /)).toHaveAttribute('datetime', own.resets_at);
  fireEvent.click(screen.getByRole('button', { name: 'Refresh photo balance' }));
  expect(await screen.findByText('1 photo generation left')).toBeVisible();
  expect(screen.getByText('0 of 99 monthly credits left')).toBeVisible();
  expect(screen.getByText('1 extra')).toBeVisible();
  expect(screen.queryByText(/Ask an admin/)).toBeNull();
});
it.each([['admin',true,false],['client',true,false],['salesrep',false,false],['rep',true,true]] as const)(
  'does not query credits for %s active=%s impersonation=%s', (role, active, impersonating) => {
    auth.user.role = role;
    auth.user.isActive = active;
    auth.isImpersonating = impersonating;
    expect(mount().container).toBeEmptyDOMElement();
    expect(apiClient.get).not.toHaveBeenCalled();
  });
it('shows an unavailable state instead of a different account balance', async () => {
  vi.mocked(apiClient.get).mockResolvedValue({ data: { data: { ...own, id: 42 } } });
  mount();
  expect(await screen.findByRole('alert')).toHaveTextContent('Photo balance unavailable');
  expect(screen.queryByText(/0 photo generations/)).toBeNull();
});
