// @vitest-environment jsdom
import { beforeEach, afterEach, it, expect, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { apiClient } from '@/services/api';
import { createDesign, type SocialFormat } from './editorModel';
import {
  studio,
  packDesign,
  weekDates,
  names,
  scheduleDate,
  root,
  type Post,
  type LinkState,
} from './studioApi';
import { StudioShell } from './SocialStudio';
import { Review } from './StudioReview';
import { rememberTransferredVideo } from './transferredVideo';
import { Accounts, Calendar } from './StudioManage';
import { renderBlob } from './render';
import { canExportReel } from './reelEncode';
vi.mock('./reelEncode', () => ({ canExportReel: vi.fn() }));
vi.mock('@/services/api', () => ({ apiClient: { post: vi.fn() } }));
const viewer = vi.hoisted(() => ({ role: 'editing_manager' }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: viewer }) }));
vi.mock('./render', () => ({
  renderBlob: vi.fn(async () => new Blob(['photo'], { type: 'image/jpeg' })),
}));
beforeEach(() => {
  vi.mocked(canExportReel).mockReset().mockResolvedValue(true);
  vi.mocked(renderBlob).mockClear();
  localStorage.setItem('user', JSON.stringify({ id: 7, role: 'client' }));
  localStorage.setItem('authToken', 'session-for-test');
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL() {
        return 'blob:preview';
      }
      static revokeObjectURL() {}
    },
  );
});
afterEach(() => {
  cleanup();
  viewer.role = 'editing_manager';
  vi.useRealTimers();
  localStorage.clear();
  sessionStorage.clear();
  vi.mocked(apiClient.post).mockReset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
function open(node: React.ReactNode, route = root) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = (content: React.ReactNode) => (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path={root + '/*'} element={content} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
  const view = render(tree(node));
  return {
    client,
    unmount: view.unmount,
    change: (content: React.ReactNode) => view.rerender(tree(content)),
  };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
it('keeps private media IDs and drops expiring URLs and posters from the server document', () => {
  const media = {
    id: 'one',
    name: 'a',
    kind: 'image' as const,
    url: 'blob:local',
    poster: 'https://example.org/photo',
  };
  const doc = packDesign('Home', createDesign('carousel', [media, media]), 'listing');
  expect(doc.assetIds).toEqual(['one']);
  expect(JSON.stringify(doc)).not.toMatch(/blob:|https:/);
  expect(doc.listingId).toBe('listing');
});
it('allows original artwork with no shoot and validates the current local week and schedule', () => {
  expect(packDesign('', createDesign('custom'), null).listingId).toBeNull();
  expect(weekDates(new Date(2027, 0, 1)).map((d) => d.getDay())).toEqual([1, 2, 3, 4, 5, 6, 0]);
  expect(() => scheduleDate('2026-02-31T11:00')).toThrow();
  expect(() => scheduleDate('2000-01-01T00:00')).toThrow();
  expect(Object.keys(names)).toHaveLength(16);
});
it('includes posts beyond the initial calendar page', async () => {
  const post = {
    status: 'scheduled',
    title: 'Opening',
    format: 'image',
    mode: 'manual',
    scheduledAt: new Date().toISOString(),
    channel: 'linkedin',
    assetIds: [],
  } as unknown as Post;
  const list = vi
    .spyOn(studio, 'posts')
    .mockImplementation(async (page) =>
      page === 1
        ? Array.from({ length: 100 }, (_, i) => ({ ...post, id: String(i) }))
        : [{ ...post, id: '100', title: 'Older approval' }],
    );
  open(<StudioShell scope="7" />, root + '/calendar');
  fireEvent.click(await screen.findByText('Load earlier posts'));
  expect(await screen.findByText('Older approval')).toBeTruthy();
  expect(list.mock.calls.map((c) => c[0])).toEqual([1, 2]);
});
it('previews the actual destination captions and clears prior approval after edits', async () => {
  const design = createDesign('image');
  design.postCaption = 'Base caption';
  vi.spyOn(studio, 'channels').mockResolvedValue(
    ['instagram', 'linkedin'].map((code) => ({ code, name: names[code], direct: false, manual: true })),
  );
  vi.spyOn(studio, 'connections').mockResolvedValue({ accounts: [], configured: false, channels: [] });
  const send = vi.spyOn(studio, 'schedule');
  open(
    <Review
      scope="7"
      design={design}
      row={{ ...packDesign('Home', design, null), id: 'a', version: 1, updatedAt: '' }}
      onBack={() => {}}
    />,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'LinkedIn' }));
  fireEvent.click(screen.getByRole('button', { name: 'Instagram' }));
  const agree = screen.getByRole('checkbox') as HTMLInputElement;
  fireEvent.click(agree);
  expect(agree.checked).toBe(true);
  fireEvent.click(screen.getByText('Customize LinkedIn caption'));
  fireEvent.change(screen.getByLabelText('LinkedIn caption'), {
    target: { value: 'Actual company copy' },
  });
  await waitFor(() =>
    expect(Array.from(document.querySelectorAll('.ss-proof .ss-words'), (x) => x.textContent)).toEqual([
      'Actual company copy',
      'Base caption',
    ]),
  );
  expect(agree.checked).toBe(false);
  expect(send).not.toHaveBeenCalled();
});
it('prevents a fresh schedule after reload until an interrupted approval has been checked', async () => {
  const design = createDesign('image');
  vi.spyOn(studio, 'connections').mockResolvedValue({ accounts: [], configured: false, channels: [] });
  vi.spyOn(studio, 'channels').mockResolvedValue([
    { code: 'linkedin', name: 'LinkedIn', direct: false, manual: true },
  ]);
  localStorage.setItem('social-confirm:7:a', 'existing-key');
  const check = vi.spyOn(studio, 'receipts').mockResolvedValue([]);
  const send = vi.spyOn(studio, 'schedule');
  open(
    <Review
      scope="7"
      design={design}
      row={{ ...packDesign('Home', design, null), id: 'a', version: 1, updatedAt: '' }}
      onBack={() => {}}
    />,
  );
  fireEvent.click(screen.getByText('Check existing receipt'));
  await screen.findByText(/No matching receipt/);
  expect(check).toHaveBeenCalledWith('existing-key', expect.any(AbortSignal));
  expect(localStorage.getItem('social-confirm:7:a')).toBe('existing-key');
  expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false);
  expect(send).not.toHaveBeenCalled();
});

const linkedin: LinkState = {
  configured: true,
  channels: ['linkedin'],
  accounts: [
    { id: 'p1', channel: 'linkedin', label: 'Personal', formats: ['image'] },
    { id: 'p2', channel: 'linkedin', label: 'Agency', formats: ['image'] },
  ],
};
function popup() {
  const tab = {
    location: { href: 'about:blank', replace: vi.fn() },
    close: vi.fn(),
    opener: window as Window | null,
  };
  vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
  return tab;
}
it('opens the selected network in an isolated tab, refreshes and disconnects only the chosen profile', async () => {
  const tab = popup();
  const url = 'https://app.postforme.dev/connect/linkedin?state=test';
  const connections = vi.spyOn(studio, 'connections').mockResolvedValue({ ...linkedin, accounts: [] });
  const post = vi
    .mocked(apiClient.post)
    .mockResolvedValueOnce({ data: { data: { url } } })
    .mockResolvedValueOnce({ data: { data: linkedin } })
    .mockResolvedValueOnce({ data: { data: { ...linkedin, accounts: [linkedin.accounts[0]] } } });
  open(<Accounts scope="7" />);
  const loading = screen.getByRole('status', { name: 'Loading connected accounts' });
  expect(loading.querySelector('.page-loading-logo')).toBeTruthy();
  expect(screen.queryByText('Finish in app')).toBeNull();
  fireEvent.click(await screen.findByRole('button', { name: /LinkedIn .*Connect$/ }));
  expect(loading.isConnected).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: /Connect LinkedIn/ }));
  await screen.findByText(/Finish linking/);
  expect(post).toHaveBeenCalledWith(
    '/social-studio/accounts/link',
    { channel: 'linkedin' },
    expect.objectContaining({ signal: expect.any(AbortSignal) }),
  );
  expect(tab.opener).toBeNull();
  expect(tab.location.replace).toHaveBeenCalledWith(url);
  fireEvent.click(screen.getByText('Refresh accounts'));
  fireEvent.click(await screen.findByText('2 connected profiles'));
  expect(screen.getByRole('button', { name: /Add another profile/ })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Disconnect Agency' }));
  await screen.findByText(/Account disconnected/);
  expect(post.mock.calls.map(([path]) => path)).toEqual([
    '/social-studio/accounts/link',
    '/social-studio/accounts/refresh',
    '/social-studio/accounts/p2/disconnect',
  ]);
  expect(screen.getByText('Personal')).toBeTruthy();
  expect(connections).toHaveBeenCalledTimes(1);
});
it('syncs on returning to the original tab and coalesces mobile resume events', async () => {
  popup();
  vi.spyOn(studio, 'connections').mockResolvedValue({ ...linkedin, accounts: [] });
  vi.spyOn(studio, 'link').mockResolvedValue({ url: 'https://app.postforme.dev/link?state=private' });
  const refresh = vi.spyOn(studio, 'refresh').mockResolvedValue(linkedin);
  open(<Accounts scope="7" />);
  fireEvent.click(await screen.findByRole('button', { name: /LinkedIn .*Connect$/ }));
  fireEvent.click(screen.getByRole('button', { name: /Connect LinkedIn/ }));
  await screen.findByText(/Finish linking/);
  expect(refresh).not.toHaveBeenCalled();
  expect(localStorage.getItem('social-link:7')).not.toContain('private');
  fireEvent(window, new Event('focus'));
  fireEvent(document, new Event('visibilitychange'));
  fireEvent(window, new Event('pageshow'));
  await screen.findByText('Connected');
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem('social-link:7')).toBeNull();
  expect(screen.getByText('2 connected profiles')).toBeTruthy();
});

it('does not accept an account from a redirect or sync a different client’s login', async () => {
  vi.spyOn(studio, 'connections').mockResolvedValue({ ...linkedin, accounts: [] });
  const refresh = vi.spyOn(studio, 'refresh');
  localStorage.setItem('social-link:8', JSON.stringify({ channel: 'linkedin', count: 0, started: Date.now() }));
  localStorage.setItem('social-link:7', JSON.stringify({ channel: 'linkedin', count: 0, started: Date.now() - 3600000 }));
  open(<Accounts scope="7" />, root + '/accounts?provider=linkedin&isSuccess=true&accountIds=fake');
  await screen.findByRole('button', { name: /LinkedIn .*Connect$/ });
  fireEvent(window, new Event('pageshow'));
  expect(refresh).not.toHaveBeenCalled();
  expect(screen.queryByText('Connected')).toBeNull();
  expect(localStorage.getItem('social-link:8')).not.toBeNull();
});

it('handles cancelled sign-in without displaying provider errors or claiming a connection', async () => {
  vi.spyOn(studio, 'connections').mockResolvedValue({ ...linkedin, accounts: [] });
  const refresh = vi.spyOn(studio, 'refresh');
  localStorage.setItem('social-link:7', JSON.stringify({ channel: 'linkedin', count: 0, started: Date.now() }));
  open(<Accounts scope="7" />, root + '/accounts?provider=linkedin&isSuccess=false&error=private');
  await screen.findByText(/Connection cancelled/);
  fireEvent(window, new Event('focus'));
  expect(screen.queryByText(/private/)).toBeNull();
  expect(refresh).not.toHaveBeenCalled();
  expect(localStorage.getItem('social-link:7')).toBeNull();
});

it('aborts a returning profile refresh if the signed-in client changes', async () => {
  vi.spyOn(studio, 'connections').mockResolvedValue({ ...linkedin, accounts: [] });
  const pending = deferred<LinkState>();
  const refresh = vi.spyOn(studio, 'refresh').mockReturnValue(pending.promise);
  localStorage.setItem('social-link:7', JSON.stringify({ channel: 'linkedin', count: 0, started: Date.now() }));
  const { client } = open(<Accounts scope="7" />, root + '/accounts?provider=linkedin&isSuccess=true');
  await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  localStorage.setItem('authToken', 'new-session');
  fireEvent(window, new Event('storage'));
  expect(refresh.mock.calls[0][0]?.aborted).toBe(true);
  await act(async () => pending.resolve(linkedin));
  await screen.findByText(/sign-in changed/);
  expect(client.getQueryData<LinkState>(['social', '7', 'links'])?.accounts).not.toEqual(linkedin.accounts);
});

it('closes the empty tab on a mismatched channel and never sends it to an unverified URL', async () => {
  const tab = popup();
  vi.spyOn(studio, 'connections').mockResolvedValue(linkedin);
  vi.spyOn(studio, 'link').mockResolvedValue({ url: 'https://www.facebook.com/' });
  open(<Accounts scope="7" />);
  fireEvent.click(await screen.findByText('2 connected profiles'));
  fireEvent.click(screen.getByRole('button', { name: /Add another profile/ }));
  await screen.findByText(/Could not open a verified/);
  expect(tab.close).toHaveBeenCalled();
  expect(tab.location.replace).not.toHaveBeenCalled();
  expect(localStorage.getItem('social-link:7')).toBeNull();
});
it('does not create a connection request when pop-ups are blocked', async () => {
  vi.spyOn(window, 'open').mockReturnValue(null);
  vi.spyOn(studio, 'connections').mockResolvedValue(linkedin);
  open(<Accounts scope="7" />);
  fireEvent.click(await screen.findByText('2 connected profiles'));
  fireEvent.click(screen.getByRole('button', { name: /Add another profile/ }));
  await screen.findByText(/Allow pop-ups/);
  expect(localStorage.getItem('social-link:7')).toBeNull();
  expect(apiClient.post).not.toHaveBeenCalled();
});
it('keeps all sixteen manual channels available when connections are disabled', async () => {
  vi.spyOn(studio, 'connections').mockResolvedValue({ ...linkedin, configured: false, accounts: [] });
  open(<Accounts scope="7" />);
  await screen.findByText(/Direct connections are currently off/);
  expect(screen.getAllByText('Finish in app')).toHaveLength(16);
  expect((screen.getByText('Refresh accounts') as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByText('LinkedIn'));
  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByText(/save a reminder/)).toBeTruthy();
  expect(dialog.queryByText(/Post for Me/)).toBeNull();
  expect(apiClient.post).not.toHaveBeenCalled();
});

function openReview(
  links: LinkState,
  format: SocialFormat = 'image',
  direct = links.channels,
  takeDownloadedVideo?: () => Blob | undefined,
  downloadedVideoExpiry?: () => number | undefined,
  design = createDesign(format),
) {
  vi.spyOn(studio, 'connections').mockResolvedValue(links);
  vi.spyOn(studio, 'channels').mockResolvedValue(
    links.channels.map((code) => ({
      code,
      name: names[code],
      manual: true,
      direct: direct.includes(code),
    })),
  );
  vi.spyOn(studio, 'upload').mockResolvedValue({ id: 'asset', name: 'image', mime: 'image/jpeg' });
  const send = vi.spyOn(studio, 'schedule').mockResolvedValue([{ id: 'post' } as Post]);
  const view = (scope: string) => (
    <Review
      scope={scope}
      design={design}
      takeDownloadedVideo={takeDownloadedVideo}
      downloadedVideoExpiry={downloadedVideoExpiry}
      row={{ ...packDesign('Home', design, null), id: 'a', version: 1, updatedAt: '' }}
      onBack={() => {}}
    />
  );
  const { client, change, unmount } = open(view('7'));
  return { client, unmount, changeScope: (scope: string) => change(view(scope)), send };
}
function betaClient() {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-28T12:00:00Z'));
  viewer.role = 'client';
}

it('blocks a new MP4 on a capable browser in beta without blocking the still preview', async () => {
  betaClient();
  const { send } = openReview(linkedin, 'reel', []);
  fireEvent.click(await screen.findByRole('button', { name: 'LinkedIn' }));
  await waitFor(() => expect(canExportReel).toHaveBeenCalled());
  expect(screen.getByRole('timer')).toBeTruthy();
  expect((screen.getByRole('checkbox') as HTMLInputElement).disabled).toBe(true);
  const submit = screen.getByText('Save sharing reminders') as HTMLButtonElement;
  expect(submit.disabled).toBe(true);
  fireEvent.submit(submit.form!);
  expect(renderBlob).toHaveBeenCalledTimes(1);
  expect(vi.mocked(renderBlob).mock.calls[0][1]).toMatchObject({ type: 'image/jpeg' });
  expect(studio.upload).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});

it('allows approval of an exact transferred MP4 during beta without a render or upload', async () => {
  betaClient();
  const asset = { id: 'movie-1', mime: 'video/mp4', name: 'tour.mp4' };
  const design = createDesign('reel', [
    { id: asset.id, name: asset.name, kind: 'video', url: 'blob:private', duration: 12 },
  ]);
  const row = { ...packDesign('Home', design, null), id: 'a', version: 1, updatedAt: '' };
  rememberTransferredVideo('7', row, design, asset, 1234);
  const { send } = openReview(linkedin, 'reel', [], undefined, undefined, design);
  fireEvent.click(await screen.findByRole('button', { name: 'LinkedIn' }));
  expect(screen.queryByRole('timer')).toBeNull();
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByText('Save sharing reminders'));
  await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  expect(send.mock.calls[0][0].destinations[0].assetIds).toEqual([asset.id]);
  expect(studio.upload).not.toHaveBeenCalled();
  expect(renderBlob).toHaveBeenCalledTimes(1);
});

it('blocks approval before consent on a browser without MP4, even when a download handler exists', async () => {
  vi.mocked(canExportReel).mockResolvedValue(false);
  const take = vi.fn();
  const { send } = openReview(linkedin, 'reel', [], take, () => undefined);
  await screen.findByText(/MP4 sharing is unavailable/);
  fireEvent.click(await screen.findByRole('button', { name: 'LinkedIn' }));
  expect((screen.getByRole('checkbox') as HTMLInputElement).disabled).toBe(true);
  const submit = screen.getByText('Save sharing reminders') as HTMLButtonElement;
  expect(submit.disabled).toBe(true);
  fireEvent.submit(submit.form!);
  expect(renderBlob).toHaveBeenCalledTimes(1);
  expect(take).not.toHaveBeenCalled();
  expect(studio.upload).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});

it.each(['unsupported browser', 'video beta'])('keeps retries after consuming a matching MP4 during %s', async (mode) => {
  if (mode === 'video beta') betaClient();
  else vi.mocked(canExportReel).mockResolvedValue(false);
  const expires = Date.now() + 60_000;
  const take = vi.fn(() => new Blob(['movie'], { type: 'video/mp4' }));
  const { send } = openReview(linkedin, 'reel', [], take, () => take.mock.calls.length ? undefined : expires);
  send.mockRejectedValueOnce(new Error('Interrupted'));
  fireEvent.click(await screen.findByRole('button', { name: 'LinkedIn' }));
  await waitFor(() => expect(canExportReel).toHaveBeenCalled());
  expect(take).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByText('Save sharing reminders'));
  fireEvent.click(await screen.findByText('Confirm same request'));
  await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
  expect(send.mock.calls[0].slice(0, 2)).toEqual(send.mock.calls[1].slice(0, 2));
  expect(take).toHaveBeenCalledTimes(1);
  expect(studio.upload).toHaveBeenCalledTimes(1);
  expect(renderBlob).toHaveBeenCalledTimes(1);
});

it('withdraws consent when the available MP4 expires during review', async () => {
  vi.mocked(canExportReel).mockResolvedValue(false);
  const expires = Date.now() + 60000;
  const take = vi.fn(() => undefined);
  const { send } = openReview(linkedin, 'reel', [], take, () => Date.now() < expires ? expires : undefined);
  fireEvent.click(await screen.findByRole('button', { name: 'LinkedIn' }));
  await waitFor(() => expect(canExportReel).toHaveBeenCalled());
  const agree = screen.getByRole('checkbox') as HTMLInputElement;
  fireEvent.click(agree);
  expect(agree.checked).toBe(true);
  const now = vi.spyOn(Date, 'now').mockReturnValue(expires);
  fireEvent.click(screen.getByText('Save sharing reminders'));
  await screen.findByText(/MP4 sharing is unavailable/);
  now.mockRestore();
  expect(agree.disabled).toBe(true);
  expect(agree.checked).toBe(false);
  expect(renderBlob).toHaveBeenCalledTimes(1);
  expect(studio.upload).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});

it('requires new consent when switching profiles and submits only the approved destination', async () => {
  const { send } = openReview(linkedin);
  fireEvent.click(await screen.findByRole('button', { name: 'LinkedIn' }));
  const delivery = screen.getByLabelText('LinkedIn delivery') as HTMLSelectElement;
  expect(delivery.value).toBe('');
  expect(delivery.options).toHaveLength(3);
  fireEvent.change(delivery, { target: { value: 'p1' } });
  const agree = screen.getByRole('checkbox') as HTMLInputElement;
  fireEvent.click(agree);
  expect(agree.checked).toBe(true);
  fireEvent.change(delivery, { target: { value: 'p2' } });
  expect(agree.checked).toBe(false);
  expect(screen.getByText('LinkedIn · Agency')).toBeTruthy();
  const submit = screen.getByText('Approve and schedule') as HTMLButtonElement;
  expect(submit.disabled).toBe(true);
  fireEvent.click(agree);
  fireEvent.click(submit);
  await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  expect(send).toHaveBeenCalledWith(
    expect.objectContaining({
      approved: true,
      rightsConfirmed: true,
      destinations: [
        expect.objectContaining({
          channel: 'linkedin',
          connectionId: 'p2',
          mode: 'direct',
          assetIds: ['asset'],
        }),
      ],
    }),
    expect.any(String),
    expect.any(AbortSignal),
  );
});
it.each([
  ['unavailable', { ...linkedin, accounts: [] }, 'image', ['linkedin']],
  ['disabled', { ...linkedin, configured: false }, 'image', ['linkedin']],
  ['manual-only channel', linkedin, 'image', []],
  ['unsupported format', linkedin, 'reel', ['linkedin']],
] satisfies [string, LinkState, SocialFormat, string[]][])(
  'preserves stale direct selections until explicitly switched to manual (%s)',
  async (_, links, format, direct) => {
    sessionStorage.setItem(
      'social-review:7:a',
      JSON.stringify({ targets: { linkedin: { connectionId: 'p2' } } }),
    );
    const { send } = openReview(links, format, direct);
    await screen.findByRole('button', { name: 'LinkedIn' });
    const delivery = screen.getByLabelText('LinkedIn delivery') as HTMLSelectElement;
    expect(delivery.value).toBe('p2');
    expect(delivery.selectedOptions[0].disabled).toBe(true);
    const agree = screen.getByRole('checkbox') as HTMLInputElement;
    expect(agree.disabled).toBe(true);
    fireEvent.change(delivery, { target: { value: '' } });
    expect(delivery.options).toHaveLength(1);
    await waitFor(() => expect(agree.disabled).toBe(false));
    fireEvent.click(agree);
    fireEvent.click(screen.getByText('Save sharing reminders'));
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(send.mock.calls[0][0].destinations).toMatchObject([
      { channel: 'linkedin', mode: 'manual', connectionId: undefined },
    ]);
  },
);
it.each([false, true])('keeps direct approval and size checks on a downloaded MP4 (oversize %s)', async (large) => {
  const cached = large
    ? { size: 30_000_001, type: 'video/mp4' } as Blob
    : new Blob(['exact download'], { type: 'video/mp4' });
  const take = vi.fn(() => cached);
  const { send } = openReview({
    ...linkedin,
    accounts: [{ ...linkedin.accounts[0], formats: ['reel'] }],
  }, 'reel', ['linkedin'], take);
  fireEvent.click(await screen.findByRole('button', { name: 'LinkedIn' }));
  fireEvent.change(screen.getByLabelText('LinkedIn delivery'), { target: { value: 'p1' } });
  expect(take).not.toHaveBeenCalled();
  expect(studio.upload).not.toHaveBeenCalled();
  await waitFor(() => expect((screen.getByRole('checkbox') as HTMLInputElement).disabled).toBe(false));
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByText('Approve and schedule'));
  if (large) {
    await screen.findByText(/files over 30 MB/);
    expect(studio.upload).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  } else {
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(studio.upload).toHaveBeenCalledTimes(1);
    expect(vi.mocked(studio.upload).mock.calls[0][0]).toMatchObject({
      name: 'post-0.mp4', type: 'video/mp4', size: cached.size,
    });
    expect(send.mock.calls[0][0]).toMatchObject({
      version: 1, approved: true, destinations: [{ assetIds: ['asset'], connectionId: 'p1' }],
    });
  }
  expect(take).toHaveBeenCalledTimes(1);
});
it('blocks direct uploads over 30 MB before calling the server', async () => {
  const { send } = openReview(linkedin);
  fireEvent.click(await screen.findByRole('button', { name: 'LinkedIn' }));
  fireEvent.change(screen.getByLabelText('LinkedIn delivery'), { target: { value: 'p1' } });
  vi.mocked(renderBlob).mockResolvedValueOnce({ size: 30000001 } as Blob);
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByText('Approve and schedule'));
  await screen.findByText(/files over 30 MB/);
  expect(studio.upload).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});
it('stops before approval if the selected profile disappears during upload', async () => {
  const { client, send } = openReview(linkedin);
  let complete!: () => void;
  vi.mocked(studio.upload).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        complete = () => resolve({ id: 'asset', name: 'image', mime: 'image/jpeg' });
      }),
  );
  fireEvent.click(await screen.findByRole('button', { name: 'LinkedIn' }));
  fireEvent.change(screen.getByLabelText('LinkedIn delivery'), { target: { value: 'p1' } });
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByText('Approve and schedule'));
  await screen.findByText('Saving file 1 of 1');
  client.setQueryData(['social', '7', 'links'], { ...linkedin, accounts: [] });
  await screen.findByText(/Profile unavailable for this design/);
  complete();
  await screen.findByText(/Review your destinations again/);
  expect(send).not.toHaveBeenCalled();
  expect(localStorage.getItem('social-confirm:7:a')).toBeNull();
  expect((screen.getByLabelText('LinkedIn delivery') as HTMLSelectElement).matches(':disabled')).toBe(
    false,
  );
});
it('requires explicit YouTube settings and sends the selected Pinterest board', async () => {
  const { send } = openReview(
    {
      configured: true,
      channels: ['youtube', 'pinterest'],
      accounts: [
        { id: 'yt', label: 'Channel', channel: 'youtube', formats: ['reel'] },
        { id: 'pin', label: 'Ideas', channel: 'pinterest', formats: ['reel'] },
      ],
    },
    'reel',
  );
  fireEvent.click(await screen.findByRole('button', { name: 'YouTube' }));
  fireEvent.click(screen.getByRole('button', { name: 'Pinterest' }));
  fireEvent.change(screen.getByLabelText('YouTube delivery'), { target: { value: 'yt' } });
  fireEvent.change(screen.getByLabelText('Pinterest delivery'), { target: { value: 'pin' } });
  const agree = screen.getByRole('checkbox') as HTMLInputElement;
  fireEvent.click(agree);
  fireEvent.click(screen.getByText('Approve and schedule'));
  expect(send).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Post title'), { target: { value: 'Home tour' } });
  fireEvent.change(screen.getByLabelText(/Visibility/), { target: { value: 'unlisted' } });
  fireEvent.change(screen.getByLabelText(/Audience/), { target: { value: 'adults' } });
  fireEvent.change(screen.getByLabelText('Board ID'), { target: { value: '123' } });
  expect(agree.checked).toBe(false);
  fireEvent.click(agree);
  fireEvent.click(screen.getByText('Approve and schedule'));
  await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  expect(send.mock.calls[0][0].destinations).toMatchObject([
    { channel: 'youtube', options: { title: 'Home tour', privacy: 'unlisted', audience: 'adults' } },
    { channel: 'pinterest', options: { boardId: '123' } },
  ]);
});
it('shows TikTok as an inbox draft during review and after sending', async () => {
  const { send } = openReview(
    {
      configured: true,
      channels: ['tiktok'],
      accounts: [{ id: 'tok', label: '@studio', channel: 'tiktok', formats: ['reel'] }],
    },
    'reel',
  );
  fireEvent.click(await screen.findByRole('button', { name: 'TikTok' }));
  fireEvent.change(screen.getByLabelText('TikTok delivery'), { target: { value: 'tok' } });
  expect(screen.getByText('TikTok · @studio · Inbox draft')).toBeTruthy();
  expect(send).not.toHaveBeenCalled();
  cleanup();
  const post = {
    id: 'tt',
    title: 'Tour',
    channel: 'tiktok',
    mode: 'direct',
    status: 'manual_ready',
    scheduledAt: new Date().toISOString(),
    receiptId: 'receipt',
    assetIds: [],
  } as unknown as Post;
  open(<Calendar posts={[post]} refresh={vi.fn()} />);
  fireEvent.click(screen.getByText('Draft sent to inbox'));
  expect(screen.getByText(/Finish publishing your draft/)).toBeTruthy();
  expect(screen.queryByText('Published')).toBeNull();
});

it.each(['unmount', 'scope', 'storage', 'storage-event', 'different-tab'])(
  'cancels pending authorization without navigating after a change (%s)',
  async (change) => {
    const tab = popup();
    const launch = deferred<{ url: string }>();
    vi.spyOn(studio, 'connections').mockResolvedValue(linkedin);
    const link = vi.spyOn(studio, 'link').mockReturnValue(launch.promise);
    const view = open(<Accounts scope="7" />);
    fireEvent.click(await screen.findByText('2 connected profiles'));
    fireEvent.click(screen.getByRole('button', { name: /Add another profile/ }));
    const signal = link.mock.calls[0][1]!;
    if (change === 'unmount') view.unmount();
    if (change === 'different-tab') {
      tab.location.href = 'https://example.test';
      view.unmount();
    }
    if (change === 'scope') view.change(<Accounts scope="8" />);
    if (change.startsWith('storage')) {
      localStorage.setItem('user', JSON.stringify({ id: 9, role: 'client' }));
      if (change === 'storage-event') fireEvent(window, new StorageEvent('storage', { key: 'user' }));
    }
    if (change !== 'storage') expect(signal.aborted).toBe(true);
    await act(async () => launch.resolve({ url: 'https://auth.postforme.dev/oauth' }));
    expect(signal.aborted).toBe(true);
    expect(tab.close).toHaveBeenCalledTimes(change === 'different-tab' ? 0 : 1);
    expect(tab.location.replace).not.toHaveBeenCalled();
  },
);
it('refetches the local state after remote disconnect fails and offers the exact retry', async () => {
  const pending = { ...linkedin.accounts[1], formats: [], disconnectPending: true };
  const lookup = vi
    .spyOn(studio, 'connections')
    .mockResolvedValueOnce(linkedin)
    .mockResolvedValue({ ...linkedin, accounts: [pending] });
  const disconnect = vi
    .spyOn(studio, 'disconnect')
    .mockRejectedValueOnce(new Error('Remote disconnect unavailable'))
    .mockResolvedValue({ ...linkedin, accounts: [] });
  open(<Accounts scope="7" />);
  fireEvent.click(await screen.findByText('2 connected profiles'));
  fireEvent.click(screen.getByRole('button', { name: 'Disconnect Agency' }));
  await screen.findByText('Remote disconnect unavailable');
  expect(lookup).toHaveBeenCalledTimes(2);
  fireEvent.click(await screen.findByText('Retry disconnect'));
  fireEvent.click(screen.getByRole('button', { name: 'Retry disconnect Agency' }));
  await screen.findByText(/Already submitted posts may still publish/);
  expect(disconnect.mock.calls.map(([id]) => id)).toEqual(['p2', 'p2']);
});
async function approveLinkedIn() {
  fireEvent.click(await screen.findByRole('button', { name: 'LinkedIn' }));
  fireEvent.change(screen.getByLabelText('LinkedIn delivery'), { target: { value: 'p1' } });
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByText('Approve and schedule'));
}
it.each(['unmount', 'scope', 'storage', 'token', 'impersonation'])(
  'does not confirm a post after login or scope changes during upload (%s)',
  async (change) => {
    const view = openReview(linkedin);
    const file = deferred<Awaited<ReturnType<typeof studio.upload>>>();
    vi.mocked(studio.upload).mockReturnValueOnce(file.promise);
    await approveLinkedIn();
    await screen.findByText('Saving file 1 of 1');
    const signal = vi.mocked(studio.upload).mock.calls[0][1]!;
    if (change === 'unmount') view.unmount();
    if (change === 'scope') {
      localStorage.setItem('user', JSON.stringify({ id: 9, role: 'client' }));
      view.changeScope('9');
    }
    if (change === 'storage') localStorage.setItem('user', JSON.stringify({ id: 9, role: 'client' }));
    if (change === 'token') localStorage.setItem('authToken', 'new-session');
    if (change === 'impersonation') localStorage.setItem('originalUser', '{}');
    await act(async () => file.resolve({ id: 'asset', name: 'image', mime: 'image/jpeg' }));
    expect(signal.aborted).toBe(true);
    expect(view.send).not.toHaveBeenCalled();
    expect(localStorage.getItem('social-confirm:7:a')).toBeNull();
    expect(localStorage.getItem('social-confirm:9:a')).toBeNull();
    if (change === 'scope') {
      expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false);
      expect(screen.queryByLabelText('LinkedIn delivery')).toBeNull();
    } else if (change !== 'unmount')
      expect(screen.getByRole('alert').textContent).toMatch(/sign-in changed/);
  },
);
it('permanently revokes an active render when the profile disappears then reappears', async () => {
  const { client, send } = openReview(linkedin);
  const render = deferred<Blob>();
  await screen.findByAltText('Rendered design');
  vi.mocked(renderBlob).mockReturnValueOnce(render.promise);
  await approveLinkedIn();
  await screen.findByText('Rendering 1 of 1');
  client.setQueryData(['social', '7', 'links'], { ...linkedin, accounts: [] });
  await screen.findByText(/Profile unavailable for this design/);
  client.setQueryData(['social', '7', 'links'], linkedin);
  await screen.findByText('LinkedIn · Personal');
  await act(async () => render.resolve(new Blob(['photo'], { type: 'image/jpeg' })));
  expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false);
  expect(studio.upload).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
  expect((screen.getByText('Approve and schedule') as HTMLButtonElement).disabled).toBe(true);
});
it('reconciles the original immediate post after a lost response and a rate-limited retry', async () => {
  const { send } = openReview(linkedin);
  send.mockRejectedValueOnce(new Error('Lost response')).mockRejectedValueOnce({
    response: { status: 429 },
  });
  const receipts = vi.spyOn(studio, 'receipts').mockResolvedValue([
    { id: 'accepted', scheduledAt: '2026-12-19T14:00:00Z' } as Post,
  ]);
  fireEvent.click(screen.getByText('Next available run'));
  await approveLinkedIn();
  fireEvent.click(await screen.findByText('Confirm same request'));
  const check = await screen.findByText('Check existing receipt');
  const key = send.mock.calls[0][1];
  expect(key).toBeTruthy();
  expect(send.mock.calls[1][1]).toBe(key);
  expect(send.mock.calls[1][0]).toEqual(send.mock.calls[0][0]);
  expect(localStorage.getItem('social-confirm:7:a')).toBe(key);
  expect((screen.getByText('Approve and schedule') as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(check);
  await waitFor(() => expect(localStorage.getItem('social-confirm:7:a')).toBeNull());
  expect(receipts).toHaveBeenCalledWith(key, expect.any(AbortSignal));
  expect(send).toHaveBeenCalledTimes(2);
});

it.each(['scope', 'storage'])(
  'never retries another client’s interrupted request (%s)',
  async (change) => {
    const view = openReview(linkedin);
    view.send.mockRejectedValueOnce(new Error('Connection interrupted'));
    await approveLinkedIn();
    const retry = await screen.findByText('Confirm same request');
    const key = localStorage.getItem('social-confirm:7:a');
    expect(key).toBeTruthy();
    localStorage.setItem('user', JSON.stringify({ id: 9, role: 'client' }));
    if (change === 'scope') view.changeScope('9');
    else fireEvent.click(retry);
    expect(screen.queryByText('Confirm same request')).toBeNull();
    expect(view.send).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('social-confirm:7:a')).toBe(key);
    expect(localStorage.getItem('social-confirm:9:a')).toBeNull();
  },
);
