import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@testing-library/jest-dom/vitest';
import { listingStudioClient } from '@/services/listingStudioClientService';
import { getListingStudioTrials } from '@/services/listingStudioTrials';
import type { StudioCatalog, StudioOrder } from '@/types/listingStudioClient';
import { StudioClientHome } from './StudioClientHome';
import { StudioPhotos } from './StudioPhotos';
import fixtures from './studioFixtures.test-data.json';

vi.mock('@/services/listingStudioClientService', () => ({
  listingStudioClient: { orders: vi.fn(), order: vi.fn(), preview: vi.fn() },
}));
vi.mock('@/services/listingStudioTrials', () => ({ getListingStudioTrials: vi.fn() }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({}) }));
vi.mock('@/services/api', () => ({ apiClient: { defaults: {} } }));

const order = fixtures.order as StudioOrder;
const workspace = { accountId: '42', catalog: fixtures.catalog as StudioCatalog };
const photos = {
  ...workspace, readOnly: true, selectedOrderId: null, onSelectOrder: vi.fn(), onBack: vi.fn(),
  onRevision: vi.fn(), onNewEdit: vi.fn(), onCheckout: vi.fn(), checkoutBusy: false,
};
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
function view(children: React.ReactNode) {
  return render(<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = vi.fn(() => 'blob:preview');
    static revokeObjectURL = vi.fn();
  });
  vi.mocked(listingStudioClient.preview).mockResolvedValue(new Blob(['image'], { type: 'image/jpeg' }));
  vi.mocked(listingStudioClient.orders).mockResolvedValue({
    orders: [order], pagination: { page: 1, perPage: 12, hasMore: false, total: 1 },
  });
  vi.mocked(getListingStudioTrials).mockResolvedValue([{
    id: 'trial', service: 'twilight', status: 'completed', progress: null,
    previewAvailable: true, downloadAvailable: true, createdAt: order.createdAt,
    completedAt: null, expiresAt: null, error: null, errorCode: null,
  }]);
});
afterEach(() => { cleanup(); queryClient.clear(); vi.unstubAllGlobals(); });

describe('Listing Studio photo preview', () => {
  it('shows the seasonal card only when offered and binds its upload to the holiday preset', async () => {
    const onFile = vi.fn();
    const home = { ...workspace, name: 'Alex', onFile, onHistory: vi.fn(), onOrder: vi.fn() };
    const first = view(<StudioClientHome {...home} />);
    expect(screen.queryByRole('button', { name: /Christmas weather/ })).toBeNull();
    first.unmount();
    const service = { ...workspace.catalog.services[3], id: 'holiday' as const, name: 'Christmas weather', availableUntil: '2027-01-07T05:00:00Z' };
    view(<StudioClientHome {...home} catalog={{ ...workspace.catalog, services: [...workspace.catalog.services, service] }} />);
    const card = screen.getByRole('button', { name: /Christmas weather/ });
    expect(card.querySelector('img')).toHaveAttribute('src', '/images/lightbox-edits/holiday.webp');
    expect(card).toHaveTextContent('Through Jan 6');
    await userEvent.click(card);
    const file = new File(['photo'], 'house.jpg', { type: 'image/jpeg' });
    await userEvent.upload(screen.getByLabelText('Upload your listing photo'), file);
    expect(onFile).toHaveBeenCalledWith(file, 'holiday');
  });
  it('allows preset browsing and prevents upload by click or drop', async () => {
    const onFile = vi.fn();
    view(<StudioClientHome {...workspace} name="Alex" generations={135} readOnly onFile={onFile} onHistory={vi.fn()} onOrder={vi.fn()} />);
    expect(screen.getByText('135 generation credits')).toBeVisible();
    const preset = screen.getByRole('button', { name: /Decluttering/ });
    await userEvent.click(preset);
    expect(preset).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByLabelText('Upload your listing photo')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Upload photo/ })).toBeDisabled();
    const file = new File(['image'], 'photo.jpg', { type: 'image/jpeg' });
    fireEvent.drop(screen.getByLabelText('Start a photo edit'), { dataTransfer: { files: [file] } });
    expect(onFile).not.toHaveBeenCalled();
  });

  it('keeps each preset image paired with its upload action', async () => {
    const onFile = vi.fn();
    view(<StudioClientHome {...workspace} name="Alex" onFile={onFile} onHistory={vi.fn()} onOrder={vi.fn()} />);
    const cards = within(screen.getByRole('region', { name: 'Available photo edits' }));
    const input = screen.getByLabelText('Upload your listing photo');
    const openPicker = vi.fn();
    input.addEventListener('click', openPicker);
    for (const [label, service, filename] of [
      ['Virtual staging', 'staging', 'staging-bedroom-v2.webp'],
      ['Decluttering', 'decluttering', 'declutter-kitchen-v2.webp'],
      ['Green grass', 'grass', 'grass-farmhouse-v2.webp'],
      ['Digital twilight', 'twilight', 'twilight.png'],
    ]) {
      const card = cards.getByRole('button', { name: new RegExp(label) });
      expect(card.querySelector('img')).toHaveAttribute('src', '/studio-assets/listing-studio/' + filename);
      await userEvent.click(card);
      expect(openPicker).toHaveBeenCalledTimes(1);
      openPicker.mockClear();
      const file = new File(['image'], service + '.jpg', { type: 'image/jpeg' });
      fireEvent.change(input, { target: { files: [file] } });
      expect(onFile).toHaveBeenLastCalledWith(file, service);
    }
  });

  it('keeps direct client uploads enabled', async () => {
    const onFile = vi.fn();
    view(<StudioClientHome {...workspace} name="Alex" onFile={onFile} onHistory={vi.fn()} onOrder={vi.fn()} />);
    const file = new File(['image'], 'photo.jpg', { type: 'image/jpeg' });
    await userEvent.upload(screen.getByLabelText('Upload your listing photo'), file);
    expect(onFile).toHaveBeenCalledWith(file, 'staging');
  });

  it('shows saved trials and lets staff open existing edits without creating, revising or downloading', async () => {
    view(<StudioPhotos {...photos} />);
    await screen.findByText('Digital twilight');
    await userEvent.click(await screen.findByRole('button', { name: /Green grass/ }));
    expect(photos.onSelectOrder).toHaveBeenCalledWith(order.id);
    expect(screen.queryByRole('button', { name: /new edit|download|team revision/i })).not.toBeInTheDocument();
  });

  it('keeps comparisons and version switching while ignoring writable order flags', async () => {
    vi.mocked(listingStudioClient.order).mockResolvedValue({
      ...order,
      item: { ...order.item, status: 'completed', previewAvailable: true, downloadAvailable: true },
      actions: { ...order.actions, canDownload: true, canRequestRevision: true },
      aiRevisions: {
        limit: 3, used: 1, remaining: 2, active: null, canRequest: true,
        versions: [{ id: 'initial', number: 0, createdAt: null }, { id: 'latest', number: 1, createdAt: null }],
      },
    });
    view(<StudioPhotos {...photos} selectedOrderId={order.id} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Before' }));
    expect(screen.getByRole('button', { name: 'Before' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Compare' }));
    expect(screen.getByRole('button', { name: 'Compare' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.selectOptions(screen.getByLabelText('Saved version'), 'initial');
    expect(listingStudioClient.preview).toHaveBeenCalledWith(order.id, 'result', expect.anything(), 'initial');
    expect(screen.queryByRole('button', { name: /new edit|another edit|revision|download/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('does not allow payment or cancellation of an existing unpaid order', async () => {
    vi.mocked(listingStudioClient.order).mockResolvedValue({
      ...order, item: { ...order.item, status: 'awaiting_funding' },
      actions: { ...order.actions, canCheckout: true, canCancel: true },
    });
    view(<StudioPhotos {...photos} selectedOrderId={order.id} />);
    await screen.findByText('Order total');
    expect(screen.queryByRole('button', { name: /pay .*securely|cancel unpaid order/i })).not.toBeInTheDocument();
  });
});
