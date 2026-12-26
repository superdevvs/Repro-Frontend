import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import StudioInsights from './StudioInsights';

const get = vi.hoisted(() => vi.fn());
vi.mock('@/services/api', () => ({ apiClient: { get } }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: { id: 17, role: 'admin' } }) }));
vi.mock('@/hooks/usePermission', () => ({ usePermission: () => ({ can: () => false }) }));
vi.mock('./StudioSwitcher', () => ({ StudioSwitcher: () => null }));

const path = '/marketing-studio/video-interest/insights';
const summary = {
  days: 30, total: 10, bySource: { reels: 6, video_editor: 2, studio: 1, holiday: 1 },
  byStatus: { pending: 4, queued: 1, sent: 3, failed: 2, skipped: 0 },
};
const interest = vi.fn();
beforeEach(() => {
  interest.mockResolvedValue(summary);
  get.mockImplementation(async (url: string, options: { params?: { days: number } }) => {
    if (url === path) return { data: await interest(options.params?.days) };
    if (url === '/marketing-studio/holiday') return { data: { startsOn: '2026-12-01', endsOn: '2027-01-06', inSeason: false } };
    if (url === '/marketing-studio/insights') return { data: {
      asOf: '2026-12-27T10:00:00Z', projects: 8, byFormat: {}, socialDesigns: 0, socialPosts: 0,
      publishedPosts: 0, photoOrders: 0, holidayOrders: 0, completedOrders: 0, videoRenders: 0,
      current: {}, recent: [], requests: 0, revisions: 0, previews: 0, holidayPreviews: 0, publishedPreviews: 0,
    } };
    throw new Error('Unexpected request');
  });
});
afterEach(() => { cleanup(); vi.resetAllMocks(); });

function show() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter><StudioInsights scope="17" /></MemoryRouter>
    </QueryClientProvider>,
  );
  return within(screen.getByRole('region', { name: 'Video interest' }));
}

it('reports unique opt-ins and separates first source from email status', async () => {
  const panel = show();
  expect(await panel.findByText('10')).toBeVisible();
  expect(get).toHaveBeenCalledWith(path, { params: { days: 30 }, signal: expect.any(AbortSignal) });
  expect(panel.getByText('Reels').parentElement).toHaveTextContent('Reels6');
  expect(panel.getByText('Video editor').parentElement).toHaveTextContent('Video editor2');
  expect(panel.getByText('Pending').parentElement).toHaveTextContent('Pending4');
  expect(panel.getByText('Sent').parentElement).toHaveTextContent('Sent3');
  expect(panel.getByText('Skipped').parentElement).toHaveTextContent('Skipped0');
});

it('follows the selected period and reloads on Refresh insights', async () => {
  const panel = show();
  await panel.findByText('10');
  interest.mockResolvedValue({ days: 7, total: 0 });
  fireEvent.change(screen.getByRole('combobox', { name: 'Reporting period' }), { target: { value: '7' } });
  expect(await panel.findByText('0')).toBeVisible();
  expect(panel.queryByText('Sent')).not.toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Refresh insights' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Refresh insights' }));
  await waitFor(() => expect(interest.mock.calls).toEqual([[30], [7], [7]]));
});

it('keeps other metrics usable during an outage and retries the interest request independently', async () => {
  interest.mockRejectedValueOnce(new Error('Unavailable'));
  const panel = show();
  expect(await panel.findByRole('alert')).toHaveTextContent('Video interest is unavailable');
  expect(await screen.findByText('Current workload')).toBeVisible();
  expect(panel.queryByText('0')).not.toBeInTheDocument();
  fireEvent.click(panel.getByRole('button', { name: 'Try again' }));
  expect(await panel.findByText('10')).toBeVisible();
  expect(get.mock.calls.filter(([url]) => url === '/marketing-studio/insights')).toHaveLength(1);
});

it('does not infer email delivery when status totals are absent', async () => {
  interest.mockResolvedValue({ ...summary, byStatus: undefined });
  const panel = show();
  expect(await panel.findByText('10')).toBeVisible();
  expect(panel.getByText('Reels')).toBeVisible();
  expect(panel.getByText('Breakdown unavailable.')).toBeVisible();
  expect(panel.queryByText('Sent')).not.toBeInTheDocument();
});
