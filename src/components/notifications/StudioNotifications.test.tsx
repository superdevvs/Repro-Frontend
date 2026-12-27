import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NotificationCenter } from './NotificationCenter';
import { studioNotificationRoute } from '@/utils/studioNotificationRoute';

const state = vi.hoisted(() => ({ mobile: false }));
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => state.mobile }));
vi.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => ({ user: { id: 17 }, role: 'editing_manager', session: { accessToken: 'example' } }),
}));
vi.mock('@/hooks/use-sms-realtime', () => ({ useSmsRealtime: () => undefined }));
vi.mock('@/hooks/use-email-realtime', () => ({ useEmailRealtime: () => undefined }));
vi.mock('@/hooks/use-shoot-realtime', () => ({ useShootRealtime: () => undefined }));

const workspace = 'c8209762-c617-45f9-8e43-4746a9613559';
const operation = 'bd6f3dbf-0a3a-43c3-8d60-32db6b6aafd1';
const project = '174c7daa-9ec5-446d-99b3-21d957c55a4e';
const minimal = '/marketing-studio/reel?take=' + workspace + '&operation=' + operation;
const target = '/marketing-studio/reel/' + project + '?' + new URLSearchParams({
  template: '1003', listing: 'lane & park / 2', film: '4a'.repeat(32), take: workspace, operation, attempt: '2',
});

function Page() {
  const location = useLocation();
  return <><NotificationCenter /><output>{location.pathname + location.search}</output></>;
}

let client: QueryClient;
const receipts = new Map<string, number>();
beforeEach(() => {
  localStorage.clear();
  receipts.clear();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  client.clear();
  vi.unstubAllGlobals();
  localStorage.clear();
});

function openBell(action: string, url = target) {
  const timestamp = new Date().toISOString();
  const base = { type: 'system', action, id: 'studio-1', timestamp, isOwnAction: false };
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, options?: RequestInit) => {
    const endpoint = String(input);
    const snapshot = () => ({ lastSeenAt: null, readIds: Object.fromEntries(receipts) });
    if (endpoint.endsWith('/api/notifications/read-state')) {
      const body = JSON.parse(String(options?.body));
      body.ids.forEach((key: string) => receipts.set(key, Date.now()));
      return { ok: true, json: async () => ({ data: snapshot() }) };
    }
    const activity = endpoint.includes('view=badge') ? base : {
      ...base, message: 'Milo Gets a Vote', actionUrl: url, actionLabel: 'Open Studio takes',
    };
    return { ok: true, json: async () => ({ data: { activity_log: [activity], read_state: snapshot() } }) };
  }));
  render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <QueryClientProvider client={client}><Page /></QueryClientProvider>
    </MemoryRouter>,
  );
}

it.each([
  [false, 'studio_video_ready', 'Your video is ready'],
  [true, 'studio_video_failed', 'Video generation failed'],
] as const)('opens the specific Studio order on first sign-in, mobile %s', async (mobile, action, title) => {
  state.mobile = mobile;
  openBell(action);
  fireEvent.click(await screen.findByRole('button', { name: /Notifications, 1 unread/ }));
  expect(await screen.findByText(title)).toBeVisible();
  expect(screen.getByRole('button', { name: /Studio \(1\)/, pressed: true })).toBeInTheDocument();
  expect(receipts.size).toBe(0);
  fireEvent.click(screen.getByRole('button', { name: /Open Studio takes/ }));
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(target));
  expect(receipts.has('studio-1')).toBe(true);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByRole('button', { name: 'Notifications' })).toBeInTheDocument();
});

it('keeps the selected tab and handles read receipts without losing a saved result', async () => {
  state.mobile = true;
  openBell('studio_video_ready', minimal);
  fireEvent.click(await screen.findByRole('button', { name: /Notifications, 1 unread/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Mark as read' }));
  expect(screen.getByText('Open Studio takes')).toBeVisible();
  expect(receipts.has('studio-1')).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Shoots' }));
  expect(screen.queryByText('Open Studio takes')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'All (1)' }));
  fireEvent.click(screen.getByText('Open Studio takes'));
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(minimal));
});

it.each([
  'https://outside.invalid' + minimal,
  '//' + minimal,
  '/dashboard?take=' + workspace + '&operation=' + operation,
  minimal + '&start=generate',
  minimal + '&take=' + project,
  minimal + '&attempt=0',
  minimal + '&film=no',
  minimal.replace(operation, ''),
  minimal.replace(workspace, 'not-an-id'),
])('rejects a link that is not an exact saved order %s', (value) => {
  expect(studioNotificationRoute(value)).toBeUndefined();
});
