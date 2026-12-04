import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShootData } from '@/types/shoots';

const mocks = vi.hoisted(() => ({ download: vi.fn(), archive: vi.fn(), toast: vi.fn(), get: vi.fn() }));
vi.mock('@/utils/shootMediaDownload', () => ({ downloadShootRawFiles: mocks.download, downloadShootMediaArchive: mocks.archive }));
vi.mock('@/services/api', () => ({ apiClient: { get: mocks.get }, getImpersonatedUserId: () => null, getApiHeaders: () => ({}) }));
vi.mock('@/hooks/useShootHistoryMapGeocoding', () => ({ useShootHistoryMapGeocoding: () => ({ geoCache: {}, setGeoCache: vi.fn() }) }));
vi.mock('@/contexts/UserPreferencesContext', () => ({ useUserPreferences: () => ({ formatDate: () => 'Sep 7, 2026' }) }));
vi.mock('@/hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light' }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mocks.toast }) }));

import { useShootHistoryData } from '@/hooks/useShootHistoryData';
import { DEFAULT_HISTORY_FILTERS, DEFAULT_OPERATIONAL_FILTERS } from './shootHistoryUtils';
import { CompletedAlbumCard } from './CompletedAlbumCard';
import { CompletedShootListRow } from './CompletedShootListRow';

const shoot = {
  id: '101', status: 'uploaded', workflowStatus: 'uploaded', scheduledDate: '2026-09-07', time: '10:00:00',
  location: { address: '12 Oak Street', city: 'Austin', state: 'TX', zip: '78701', fullAddress: '12 Oak Street, Austin, TX 78701' },
  client: { name: 'Client', email: 'client@example.invalid', totalShoots: 1 }, photographer: { name: 'Photographer' },
  services: ['Photography'], payment: { baseQuote: 0, taxRate: 0, taxAmount: 0, totalQuote: 0, totalPaid: 0 },
} as ShootData;

function HistoryDownload({ layout, role }: { layout: 'card' | 'row'; role: 'admin' | 'editor' | 'salesRep' | 'photographer' }) {
  const data = useShootHistoryData({
    toast: mocks.toast, navigate: vi.fn(), role, user: null, activeTab: 'completed', shootSort: 'date_desc',
    operationalFilters: DEFAULT_OPERATIONAL_FILTERS, historyFilters: DEFAULT_HISTORY_FILTERS,
    viewMode: layout === 'card' ? 'grid' : 'list', canViewAllShoots: true, canViewHistory: false,
    canViewInvoice: false, shouldHideClientDetails: false, isSuperAdmin: false, isAdmin: role === 'admin',
    isEditingManager: false, isPhotographer: role === 'photographer', isEditor: role === 'editor',
    formatDatePref: () => 'Sep 7, 2026', formatTime: (value) => value,
  });
  const Component = layout === 'card' ? CompletedAlbumCard : CompletedShootListRow;
  return <Component shoot={shoot} onSelect={vi.fn()} isAdmin={role === 'admin'} isEditor={role === 'editor'}
    viewerRole={role}
    onDownload={data.canDownloadHistoryShoot(shoot) ? data.handleDownloadShoot : undefined}
    isDownloading={data.downloadingShootIds.has(String(shoot.id))} />;
}

beforeEach(() => { vi.clearAllMocks(); mocks.get.mockResolvedValue({ data: { data: [] } }); });
afterEach(cleanup);

describe('history download buttons', () => {
  it.each([['card', 'admin'], ['row', 'editor']] as const)('keeps the %s button busy through failure and permits a retry', async (layout, role) => {
    let rejectDownload!: (reason: Error) => void;
    mocks.download.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectDownload = reject; }));
    await act(async () => { render(<QueryClientProvider client={new QueryClient()}><HistoryDownload layout={layout} role={role} /></QueryClientProvider>); });
    const buttons = screen.getAllByRole('button', { name: 'Downloads' });
    fireEvent.click(buttons[0]);
    fireEvent.click(buttons[0]);
    expect(mocks.download).toHaveBeenCalledTimes(1);
    expect(mocks.download).toHaveBeenCalledWith({ shootId: '101', address: '12 Oak Street, Austin, TX, 78701' });
    buttons.forEach((button) => {
      expect(button).toBeDisabled();
      expect(button).toHaveAttribute('aria-busy', 'true');
      expect(button.querySelector('svg.animate-spin')).not.toBeNull();
      expect(button.querySelector('image[href^="/brand/re/"]')).toBeNull();
    });
    await act(async () => { rejectDownload(new Error('Please retry this download.')); });
    await waitFor(() => expect(buttons[0]).toBeEnabled());
    buttons.forEach((button) => expect(button.querySelector('svg.animate-spin')).toBeNull());
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Download failed' }));
    mocks.download.mockResolvedValueOnce({ mode: 'blob' });
    fireEvent.click(buttons[0]);
    await waitFor(() => expect(mocks.download).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(buttons[0]).toHaveAttribute('aria-busy', 'false'));
    buttons.forEach((button) => expect(button.querySelector('svg.animate-spin')).toBeNull());
  });

  it('hides the photographer grid download button', async () => {
    await act(async () => { render(<QueryClientProvider client={new QueryClient()}><HistoryDownload layout="card" role="photographer" /></QueryClientProvider>); });
    expect(screen.queryByRole('button', { name: 'Downloads' })).not.toBeInTheDocument();
    expect(mocks.archive).not.toHaveBeenCalled();
    expect(mocks.download).not.toHaveBeenCalled();
  });

  it('hides both photographer list download buttons', async () => {
    await act(async () => { render(<QueryClientProvider client={new QueryClient()}><HistoryDownload layout="row" role="photographer" /></QueryClientProvider>); });
    expect(screen.queryByRole('button', { name: 'Downloads' })).not.toBeInTheDocument();
    expect(mocks.archive).not.toHaveBeenCalled();
    expect(mocks.download).not.toHaveBeenCalled();
  });

  it('keeps list downloads separate from opening the overview at the visible thumbnail', () => {
    const heroImage = 'https://images.example.test/thumb.jpg';
    const featuredShoot = { ...shoot, heroImage };
    const onSelect = vi.fn();
    const onDownload = vi.fn();
    render(<CompletedShootListRow shoot={featuredShoot} onSelect={onSelect} onDownload={onDownload} viewerRole="admin" />);

    const row = screen.getByRole('group', { name: `Open shoot for ${shoot.location.address}` });
    const image = screen.getAllByAltText(shoot.location.address)[1] as HTMLImageElement;
    const thumbnail = image.closest<HTMLElement>('[data-shoot-overview-preview]')!;
    vi.spyOn(thumbnail, 'getBoundingClientRect').mockReturnValue(new DOMRect(24, 90, 192, 106));
    vi.spyOn(image, 'complete', 'get').mockReturnValue(true);
    vi.spyOn(image, 'naturalWidth', 'get').mockReturnValue(192);

    fireEvent.click(screen.getAllByRole('button', { name: 'Downloads' })[0]);
    expect(onDownload).toHaveBeenCalledExactlyOnceWith(featuredShoot, 'full');
    expect(onSelect).not.toHaveBeenCalled();

    fireEvent.click(image);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(featuredShoot, expect.objectContaining({
      rect: expect.objectContaining({ left: 24, top: 90, width: 192, height: 106 }),
      imageUrl: heroImage,
      trigger: row,
    }));
  });

  it('keeps raw download unavailable to sales', async () => {
    await act(async () => { render(<QueryClientProvider client={new QueryClient()}><HistoryDownload layout="card" role="salesRep" /></QueryClientProvider>); });
    expect(screen.queryByRole('button', { name: 'Downloads' })).not.toBeInTheDocument();
    expect(mocks.download).not.toHaveBeenCalled();
  });
});
