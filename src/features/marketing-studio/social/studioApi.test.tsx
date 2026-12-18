// @vitest-environment jsdom
import { beforeEach, afterEach, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createDesign } from './editorModel';
import { studio, packDesign, weekDates, names, scheduleDate, root, type Post } from './studioApi';
import { StudioShell } from './SocialStudio';
import { Review } from './StudioReview';
vi.mock('@/services/api', () => ({ apiClient: {} }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({}) }));
vi.mock('./render', () => ({ renderBlob: async () => new Blob(['photo'], { type: 'image/jpeg' }) }));
beforeEach(() => {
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
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
function open(node: React.ReactNode, route = root) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path={root + '/*'} element={node} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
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
  expect(check).toHaveBeenCalledWith('existing-key');
  expect(localStorage.getItem('social-confirm:7:a')).toBe('existing-key');
  expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false);
  expect(send).not.toHaveBeenCalled();
});
