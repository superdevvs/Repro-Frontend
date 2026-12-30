import '@testing-library/jest-dom/vitest';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render as renderTab, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { invalidateShootMediaQueries } from '@/components/shoots/tabs/media/mediaMutationResult';
import { transformShootFromApi, type ApiShoot } from '@/context/shootNormalization';
import type { ShootFileData } from '@/types/shoots';
import type { FeaturedHomepageImageDraft } from './featuredHomepage';
import { ShootSettingsTab } from './ShootSettingsTab';

const mocks = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  fetch: vi.fn(),
}));

vi.mock('@/components/auth', () => ({ useAuth: () => ({ user: { id: '1', role: 'admin' } }) }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ session: { accessToken: 'fixture' }, user: { id: '1', role: 'admin' } }) }));
vi.mock('@/services/api', () => ({ getImpersonatedUserId: () => null }));
vi.mock('@/config/env', () => ({ API_BASE_URL: 'https://reprodashboard.com' }));
vi.mock('@/lib/sonner-toast', () => ({ toast: { success: mocks.success, error: mocks.error } }));
vi.mock('@/components/invoices/PaymentDialog', () => ({ PaymentDialog: () => null }));
vi.mock('@/components/dashboard/ShootAutoEditSettings', () => ({ ShootAutoEditSettings: () => null }));

// GET /shoots/127 returns storage paths, while GET /shoots/127/files returns URL
// aliases. The selected Media HERO must also be selectable from the detail shape.
// Keep its path/eligibility shape, with the ID string required by ShootFileData.
type DetailCover = ShootFileData & { mime_type: string | null; scan_status: string; is_extra?: boolean; is_client_hidden?: boolean };
const detailCover: DetailCover = {
  id: '10757',
  shoot_id: 127,
  filename: '8085 Crooked Oaks Ct-13.jpg',
  path: 'shoots/127/completed/COMPLETED_6abcdccc3942d1_55837454_8085 Crooked Oaks Ct-13.jpg',
  web_path: 'shoots/127/webs/8085 Crooked Oaks Ct-13_web.jpg',
  thumbnail_path: 'shoots/127/thumbnails/8085 Crooked Oaks Ct-13_thumbnail.jpg',
  file_type: 'image/jpeg',
  mime_type: null,
  workflow_stage: 'verified',
  scan_status: 'clean',
  is_cover: true,
  is_hidden: false,
};
const signedHero = 'https://reprodashboard.com/api/public/shoot-media/file/shoots/127/webs/8085%20Crooked%20Oaks%20Ct-13_web.jpg?expires=1900000000&signature=test-signature';
const gallery: FeaturedHomepageImageDraft[] = [
  { shoot_file_id: 10758, sort: 1, alt: 'Kitchen', focal: '60% 40%' },
  { shoot_file_id: 10759, sort: 2, alt: 'Living room', focal: '35% 50%' },
];
const apiDetail = {
  id: 127,
  address: '8085 Crooked Oaks Court',
  status: 'delivered',
  workflow_status: 'delivered',
  is_featured: true,
  hero_image: signedHero,
  files: [detailCover],
} satisfies ApiShoot;

const galleryCases: Array<[string, FeaturedHomepageImageDraft[]]> = [
  ['an empty gallery', []],
  ['an existing gallery', gallery],
];
const unsafeCoverCases: Array<[string, Partial<DetailCover>]> = [
  ['hidden', { is_hidden: true }],
  ['client-hidden', { is_client_hidden: true }],
  ['extra', { is_extra: true }],
  ['non-image', { mime_type: 'application/pdf' }],
  ['unscanned', { scan_status: 'quarantined' }],
  ['raw', { workflow_stage: 'todo' }],
];

describe('homepage cover from the shoot detail response', () => {
  let client: QueryClient;
  const render = (ui: React.ReactElement) => renderTab(ui, {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  let files: unknown[];
  beforeEach(() => {
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    files = [];
    vi.clearAllMocks();
    vi.stubGlobal('fetch', mocks.fetch);
    mocks.fetch.mockImplementation(async (_url: string, init?: RequestInit) => ({
      ok: true,
      json: async () => init?.method === 'PATCH'
        ? { data: { ...apiDetail, ...JSON.parse(String(init.body)) } }
        : { data: _url.endsWith('/files?type=edited') ? files : [] },
    }));
  });

  afterEach(() => {
    cleanup();
    client.clear();
    vi.unstubAllGlobals();
  });

  it.each(galleryCases)('saves the path-only Media HERO with %s', async (_label, images) => {
    const onUpdate = vi.fn();
    const shoot = transformShootFromApi({ ...apiDetail, featured_homepage_images: images });
    let view: ReturnType<typeof render>;
    await act(async () => {
      view = render(<ShootSettingsTab shoot={shoot} isAdmin onUpdate={onUpdate} />);
    });
    const button = screen.getByRole('button', { name: 'Set project cover' });

    expect(button).toBeEnabled();
    expect(mocks.fetch.mock.calls.some(([url]) => url.includes('/files?'))).toBe(false);
    // Prefer the presenter's signed URL; constructing one from a storage path
    // drops the signature and produces a broken preview on the protected route.
    expect(screen.getByRole('img', { name: 'Cover' })).toHaveAttribute('src', signedHero);
    await act(async () => { fireEvent.click(button); });

    const expectedImages = [
      { shoot_file_id: 10757, sort: 1, alt: '', focal: '50% 50%' },
      ...images.map((image, index) => ({ ...image, sort: index + 2 })),
    ];
    await waitFor(() => expect(mocks.success).toHaveBeenCalledWith('Homepage project cover updated.'));
    const patchCalls = mocks.fetch.mock.calls.filter(([, init]) => init?.method === 'PATCH');
    expect(patchCalls).toHaveLength(1);
    expect(patchCalls[0][0]).toBe('https://reprodashboard.com/api/shoots/127');
    expect(JSON.parse(patchCalls[0][1].body)).toEqual({ featured_homepage_images: expectedImages });
    expect(onUpdate).toHaveBeenCalledWith({
      featured_homepage_images: expectedImages,
      featuredHomepageImages: expectedImages,
    });
    expect(mocks.error).not.toHaveBeenCalled();

    await act(async () => {
      view.rerender(<ShootSettingsTab
        shoot={transformShootFromApi({ ...apiDetail, featured_homepage_images: expectedImages })}
        isAdmin
        onUpdate={onUpdate}
      />);
    });
    expect(screen.getByRole('button', { name: 'Update project cover' })).toBeEnabled();
  });

  it('uses the current edited hero when details omit files and follows a Media hero change without publishing it', async () => {
    const shoot = transformShootFromApi({ ...apiDetail, files: undefined, featured_homepage_images: gallery });
    const second = { ...detailCover, id: 10758, grid_url: 'https://reprodashboard.com/current.jpg' };
    const first = { ...detailCover, id: 10757, grid_url: 'https://reprodashboard.com/new.jpg' };
    files = [{ ...first, is_cover: false }, second];
    render(<ShootSettingsTab shoot={shoot} isAdmin />);
    expect(await screen.findByRole('button', { name: 'Update project cover' })).toBeEnabled();
    expect(screen.getByRole('img', { name: 'Cover' })).toHaveAttribute('src', second.grid_url);
    expect(mocks.fetch.mock.calls.filter(([url]) => url.includes('/files?')).map(([url]) => url))
      .toEqual(['https://reprodashboard.com/api/shoots/127/files?type=edited']);

    files = [first, { ...second, is_cover: false }];
    await act(async () => { await invalidateShootMediaQueries(client, shoot.id); });
    await waitFor(() => expect(screen.getByRole('img', { name: 'Cover' })).toHaveAttribute('src', first.grid_url));
    const patches = () => mocks.fetch.mock.calls.filter(([, init]) => init?.method === 'PATCH');
    expect(patches()).toHaveLength(0);
    const button = screen.getByRole('button', { name: 'Set project cover' });
    expect(button).toBeEnabled();
    await act(async () => { fireEvent.click(button); });
    expect(patches()).toHaveLength(1);
    expect(JSON.parse(patches()[0][1].body).featured_homepage_images.map((image: FeaturedHomepageImageDraft) => image.shoot_file_id))
      .toEqual([10757, 10758, 10759]);
  });

  it('does not infer a hero from a signed URL or a saved homepage image when the Media hero is hidden', async () => {
    files = [{ ...detailCover, is_client_hidden: true }];
    const shoot = transformShootFromApi({ ...apiDetail, files: [], featured_homepage_images: gallery });
    render(<ShootSettingsTab shoot={shoot} isAdmin />);
    expect(await screen.findByText(/Choose a photo in Media/)).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Cover' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Set project cover' })).toBeDisabled();
  });

  it('shows the server-selected hero immediately after a single approval request', async () => {
    const shoot = transformShootFromApi({ ...apiDetail, is_featured: false, featured_pending: true });
    const onUpdate = vi.fn();
    await act(async () => { render(<ShootSettingsTab shoot={shoot} isAdmin onUpdate={onUpdate} />); });
    const toggle = screen.getByRole('switch', { name: 'Featured Shoot' });
    expect(toggle).not.toBeChecked();
    expect(screen.getByText(/Media hero automatically/)).toBeInTheDocument();
    mocks.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: { ...apiDetail, featured_homepage_images: [{ shoot_file_id: 10757, sort: 1 }] } }),
    });
    await act(async () => { fireEvent.click(toggle); });
    expect(toggle).toBeChecked();
    expect(screen.getByText('Approved with a saved homepage project cover.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Update project cover' })).toBeEnabled();
    const requests = mocks.fetch.mock.calls.filter(([, init]) => init?.method === 'PATCH');
    expect(requests).toHaveLength(1);
    expect(JSON.parse(requests[0][1].body)).toEqual({ is_featured: true });
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({
      featured_homepage_images: [expect.objectContaining({ shoot_file_id: 10757 })],
      featuredHomepageImages: [expect.objectContaining({ shootFileId: 10757 })],
    }));
    expect(mocks.success).toHaveBeenCalledWith('Featured shoot approved', { description: 'Homepage project cover saved.' });
  });

  it('prompts for a cover when approved with no saved images even if a private shoot has a hero', async () => {
    const shoot = transformShootFromApi({ ...apiDetail, is_featured: false, is_private_listing: true });
    await act(async () => { render(<ShootSettingsTab shoot={shoot} isAdmin />); });
    expect(screen.getByText(/Private Exclusives require/)).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole('switch', { name: 'Featured Shoot' })); });
    expect(screen.getByText(/Saving one will publish this Private Exclusive/)).toBeInTheDocument();
    expect(mocks.success).toHaveBeenCalledWith('Approved • Cover needed', {
      description: expect.stringContaining('Media → Set hero image, then go to Settings → Homepage Project Cover → Set project cover'),
    });
    expect(screen.getByRole('button', { name: 'Set project cover' })).toBeEnabled();
  });

  it.each(unsafeCoverCases)('does not enable an unsafe %s cover just because it has paths and a signed preview', async (_label, changes) => {
    const shoot = transformShootFromApi({ ...apiDetail, files: [{ ...detailCover, ...changes }] });
    await act(async () => { render(<ShootSettingsTab shoot={shoot} isAdmin />); });
    expect(screen.getByRole('button', { name: 'Set project cover' })).toBeDisabled();
    expect(mocks.fetch.mock.calls.filter(([, init]) => init?.method === 'PATCH')).toHaveLength(0);
  });
});
