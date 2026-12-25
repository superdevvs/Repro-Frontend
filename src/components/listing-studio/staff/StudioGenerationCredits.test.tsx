import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { studioGenerationCredits } from '@/services/studioGenerationCredits';
import { StudioGenerationCredits } from './StudioGenerationCredits';

vi.mock('@/services/studioGenerationCredits', () => ({ studioGenerationCredits: { search: vi.fn(), balance: vi.fn(), topUp: vi.fn() } }));
const manager = { id: 17, name: 'Morgan Lee', email: 'morgan@example.test', role: 'editing_manager' };
const initial = { ...manager, shared_remaining: 998, unlimited: true };
const final = { data: { ...initial, shared_remaining: 1003 }, grant: { id: 8, amount: 5 } };
const renderCredits = (repsOnly = false) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>
  <StudioGenerationCredits actorId="31" repsOnly={repsOnly} /></QueryClientProvider>);
beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
  vi.mocked(studioGenerationCredits.search).mockResolvedValue([manager]);
  vi.mocked(studioGenerationCredits.balance).mockResolvedValue(initial);
});
afterEach(cleanup);
const rep = { id: 18, name: 'Rory Lee', email: 'rory@example.test', role: 'sales_rep' };
it('restricts an admin search to reps and reports extra credits separately from the monthly pool', async () => {
  const user = userEvent.setup();
  const balance = { ...rep, shared_remaining: 2, monthly_limit: 99, included_remaining: 2,
    top_up_remaining: 0, resets_at: '2027-01-01T05:00:00Z', unlimited: false };
  vi.mocked(studioGenerationCredits.search).mockResolvedValue([manager, rep]);
  vi.mocked(studioGenerationCredits.balance).mockResolvedValue(balance);
  vi.mocked(studioGenerationCredits.topUp).mockResolvedValue({ data: { ...balance, top_up_remaining: 5, shared_remaining: 7 }, grant: { id: 9, amount: 5 } });
  renderCredits(true);
  await user.type(screen.getByLabelText('Find a sales rep'), 'Lee');
  const choice = await screen.findByRole('button', { name: /Rory Lee/ });
  expect(screen.queryByText('Morgan Lee')).not.toBeInTheDocument();
  await user.click(choice);
  expect(await screen.findByText('2 of 99 monthly credits left')).toBeVisible();
  expect(screen.getByText(/^Resets /)).toHaveAttribute('datetime', balance.resets_at);
  await user.type(screen.getByLabelText('Credits to add'), '5');
  await user.click(screen.getByRole('button', { name: 'Add credits' }));
  expect(await screen.findByText('5 extra')).toBeVisible();
  expect(screen.getByText('7')).toBeVisible();
  expect(screen.getByText('2 of 99 monthly credits left')).toBeVisible();
  expect(studioGenerationCredits.topUp).toHaveBeenCalledWith(rep.id, 5, expect.any(String));
});
it('does not offer a top-up if the selected rep changed roles', async () => {
  const user = userEvent.setup();
  vi.mocked(studioGenerationCredits.search).mockResolvedValue([rep]);
  vi.mocked(studioGenerationCredits.balance).mockResolvedValue({ ...initial, id: rep.id });
  renderCredits(true);
  await user.type(screen.getByLabelText('Find a sales rep'), 'Rory');
  await user.click(await screen.findByRole('button', { name: /Rory Lee/ }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Balance could not be loaded');
  await user.type(screen.getByLabelText('Credits to add'), '2');
  expect(screen.getByRole('button', { name: 'Add credits' })).toBeDisabled();
  expect(studioGenerationCredits.topUp).not.toHaveBeenCalled();
});
it('searches staff accounts, shows the shared balance, and safely retries the same grant after a lost response', async () => {
  vi.mocked(studioGenerationCredits.topUp).mockRejectedValueOnce(new Error('timeout')).mockResolvedValue(final);
  const user = userEvent.setup();
  renderCredits();
  expect(studioGenerationCredits.search).not.toHaveBeenCalled();
  await user.type(screen.getByLabelText('Find an account'), 'Morgan');
  await user.click(await screen.findByRole('button', { name: /Morgan Lee.*Editing Manager/ }));
  expect(await screen.findByText('998')).toBeVisible();
  const add = screen.getByRole('button', { name: 'Add credits' });
  expect(add).toBeDisabled();
  await user.type(screen.getByLabelText('Credits to add'), '5');
  await user.click(add);
  expect(await screen.findByRole('alert')).toHaveTextContent('Check your connection');
  await user.click(add);
  expect(await screen.findByText('1,003')).toBeVisible();
  expect(screen.getByRole('status')).toHaveTextContent('Added 5 credits to Morgan Lee.');
  const calls = vi.mocked(studioGenerationCredits.topUp).mock.calls;
  expect(calls).toEqual([[17, 5, expect.any(String)], calls[0]]);
  expect(add).toBeDisabled();
  await user.type(screen.getByLabelText('Credits to add'), '5');
  await user.click(add);
  expect(calls[2][2]).not.toBe(calls[0][2]);
});
