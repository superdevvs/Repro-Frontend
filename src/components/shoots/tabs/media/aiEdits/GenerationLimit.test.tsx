import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MediaViewer } from '../MediaViewer';
import { mediaEnhancement } from '@/services/mediaEnhancement';
import { prepareStudioPhoto } from './prepareStudioPhoto';
import { lightboxAiEdits, type EditCatalog, type EditJob, type EditTool } from '@/services/lightboxAiEdits';
import { listingStudioClient } from '@/services/listingStudioClientService';
import { apiClient } from '@/services/api';
import fixtures from '@/components/listing-studio/client/studioFixtures.test-data.json';
import type { StudioCatalog, StudioAccount } from '@/types/listingStudioClient';
// Load the real lazy editor with the test module so its initial transform isn't timed as a user interaction.
import './GenerationLimitDialog';

vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: { id: 8 }, role: 'client' }) }));
vi.mock('@/services/api', () => ({ getApiHeaders: () => ({}), getImpersonatedUserId: () => null, apiClient: { get: vi.fn() } }));
const image = { id: '18', shoot_id: 6, filename: 'Kitchen.jpg', media_type: 'edited', fileType: 'image/jpeg', web_url: '/kitchen.jpg', content_version: 1 };
const props = { isOpen: true, onClose: vi.fn(), onIndexChange: vi.fn(), currentIndex: 0, files: [image], sourceTab: 'edited' as const,
  isClient: true, canInteractSingleMedia: true, getImageUrl: () => '/kitchen.jpg' };
let catalog: EditCatalog;
const tool: EditTool = 'virtual-staging';
async function openPreset() {
  render(<MediaViewer {...props} />);
  await userEvent.click(await screen.findByRole('tab', { name: 'AI edits' }));
  await userEvent.click(await screen.findByRole('button', { name: /Virtual staging, .* remaining/ }));
}
beforeEach(() => {
  const account = { ...fixtures.account, subscription: null, capabilities: { ...fixtures.account.capabilities, canSubscribe: true, canPayByCard: true } } as StudioAccount;
  vi.spyOn(listingStudioClient, 'account').mockResolvedValue(account);
  vi.spyOn(listingStudioClient, 'catalog').mockResolvedValue(fixtures.catalog as StudioCatalog);
  catalog = { billing: { plan: 'free' }, source: { kind: 'delivered', signature: 'signature', version: 1, width: 1920, height: 1280 }, destination: 'gallery',
    scene: { scene: 'interior', status: 'ready', suggestions: [tool], tools: [tool] }, jobs: [],
    tools: [{ id: tool, label: 'Virtual staging', enabled: false, remaining: 0, limit: 3, resets_at: null, quota_exhausted: true }] };
  vi.spyOn(lightboxAiEdits, 'catalog').mockImplementation(async () => catalog);
  vi.spyOn(lightboxAiEdits, 'start');
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:private-image') });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
  Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: vi.fn() });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); });
describe('Free lightbox generation options', () => {
  it('keeps the same snow and decorations if a preview reaches its limit and the client reviews a paid edit', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2027-01-02T12:00:00Z'));
    const studioCatalog = fixtures.catalog as StudioCatalog;
    vi.mocked(listingStudioClient.catalog).mockResolvedValue({ ...studioCatalog, services: [...studioCatalog.services, {
      ...studioCatalog.services[3], name: 'Christmas weather', id: 'holiday',
    }] });
    catalog.scene = { scene: 'exterior', status: 'ready', tools: ['holiday'], suggestions: ['holiday'] };
    catalog.tools = [{ id: 'holiday', label: 'Christmas weather', enabled: true, remaining: 1, limit: 3, resets_at: null }];
    vi.mocked(lightboxAiEdits.start).mockRejectedValue({ response: { status: 429, data: { code: 'generation_limit_reached', billing: { plan: 'free' } } } });
    const original = new Blob(['photo'], { type: 'image/jpeg' });
    original.slice = vi.fn(() => ({ arrayBuffer: () => Promise.resolve(new Uint8Array([255,216,255]).buffer) }) as unknown as Blob);
    vi.mocked(apiClient.get).mockResolvedValue({ data: original });
    const quote = vi.spyOn(listingStudioClient, 'quote');
    render(<MediaViewer {...props} />);
    await userEvent.click(await screen.findByRole('tab', { name: 'AI edits' }));
    await userEvent.click(await screen.findByRole('button', { name: /Christmas weather, .* remaining/ }));
    await userEvent.click(screen.getByRole('radio', { name: 'No snow' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Minimal' }));
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Palette' }), 'champagne');
    await userEvent.click(screen.getByRole('switch', { name: 'Add Santa' }));
    await userEvent.click(screen.getByRole('button', { name: 'Preview edit' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Keep editing your photos' }));
    await userEvent.click(await dialog.findByRole('button', { name: /Get this edit/ }));
    expect(await dialog.findByRole('radio', { name: 'No snow' })).toBeChecked();
    expect(dialog.getByRole('radio', { name: 'Minimal' })).toBeChecked();
    expect(dialog.getByRole('combobox', { name: 'Palette' })).toHaveValue('champagne');
    expect(dialog.getByRole('switch', { name: 'Add Santa' })).toHaveAttribute('aria-checked', 'true');
    expect(quote).not.toHaveBeenCalled();
  });
  it('uses Studio prices and offers the full photo for review before ordering', async () => {
    const readHeader = { arrayBuffer: () => Promise.resolve(new Uint8Array([255,216,255]).buffer) };
    const original = new Blob(['photo'], { type: 'image/jpeg' });
    original.slice = vi.fn(() => readHeader as unknown as Blob);
    vi.mocked(apiClient.get).mockResolvedValue({ data: original });
    const quote = vi.spyOn(listingStudioClient, 'quote');
    await openPreset();
    const dialog = await screen.findByRole('dialog', { name: 'Keep editing your photos' });
    const offer = await within(dialog).findByRole('button', { name: /Get this edit/ });
    const price = fixtures.catalog.services.find(item => item.id === 'staging')!.aiPriceCents;
    expect(offer).toHaveTextContent('$' + price / 100);
    expect(within(dialog).getByRole('link', { name: /View plans/ })).toHaveAttribute('href', '/marketing-studio/listing?tab=billing&source=lightbox');
    await userEvent.click(offer);
    expect(await screen.findByRole('button', { name: 'Review price' })).toBeEnabled();
    expect(apiClient.get).toHaveBeenCalledWith('/images/18/download/original', expect.objectContaining({ responseType: 'blob' }));
    expect(quote).not.toHaveBeenCalled();
    expect(lightboxAiEdits.start).not.toHaveBeenCalled();
  });
  it('handles a depleted allowance reported after clicking Preview and preserves the lightbox on dismissal', async () => {
    Object.assign(catalog.tools[0], { enabled: true, remaining: 1, quota_exhausted: false });
    vi.mocked(lightboxAiEdits.start).mockRejectedValue({ response: { status: 429, data: { code: 'generation_limit_reached', billing: { plan: 'free' } } } });
    await openPreset();
    expect(listingStudioClient.catalog).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Preview edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Keep editing your photos' });
    await within(dialog).findByRole('link', { name: /View plans/ });
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Keep editing your photos' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'AI edits' })).toBeVisible();
    expect(lightboxAiEdits.start).toHaveBeenCalledTimes(1);
  });
  it('keeps an existing matching preview reviewable at zero', async () => {
    catalog.jobs = [{ id: 23, tool, has_preview: true, status: 'ready', parent_id: null, source_version: 1, source_signature: 'signature',
      settings: { room_type: 'living', style: 'modern' }, lineage: [tool] } as EditJob];
    vi.spyOn(lightboxAiEdits, 'image').mockResolvedValue(new Blob(['image']));
    await openPreset();
    expect(screen.queryByRole('dialog', { name: 'Keep editing your photos' })).toBeNull();
    fireEvent.click(within(screen.getByRole('tabpanel')).getByRole('button', { name: 'View edited' }));
    expect(await screen.findByRole('region', { name: 'Review AI edit' })).toBeVisible();
    expect(listingStudioClient.catalog).not.toHaveBeenCalled();
  });
  it('offers plans for a batch shortfall and lists the selected photos for a single Studio order', async () => {
    Object.assign(catalog.tools[0], { enabled: true, remaining: 1, quota_exhausted: false });
    vi.mocked(lightboxAiEdits.catalog).mockImplementation(async path => ({ ...catalog, source: { ...catalog.source, signature: path } }));
    const batch = vi.spyOn(lightboxAiEdits, 'startBatch');
    render(<MediaViewer {...props} files={[image, { ...image, id: '19', filename: 'Study.jpg' }]} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Select' }));
    const rail = within(screen.getByLabelText('Choose media'));
    await userEvent.click(rail.getByRole('button', { name: 'Select Kitchen.jpg' }));
    await userEvent.click(rail.getByRole('button', { name: 'Select Study.jpg' }));
    await userEvent.click(await screen.findByRole('button', { name: 'See generation options' }));
    const dialog = await screen.findByRole('dialog', { name: 'Keep editing your photos' });
    expect(await within(dialog).findByRole('combobox')).toHaveDisplayValue('Kitchen.jpg');
    expect(within(dialog).getByText(/2 virtual staging generations. You have 1 left/)).toBeVisible();
    expect(batch).not.toHaveBeenCalled();
  });
  it('opens the plan option for exhausted video enhancement', async () => {
    vi.spyOn(mediaEnhancement, 'status').mockResolvedValue({ kind: 'video', pro: false, enabled: true, remaining: 0, limit: 1,
      billing: { plan: 'free' }, destination: 'private', can_apply: false, job: null });
    render(<MediaViewer {...props} files={[{ ...image, filename: 'Tour.mp4', fileType: 'video/mp4', media_type: 'video', original_url: '/tour.mp4' }]} />);
    await userEvent.click(await screen.findByRole('button', { name: /Enhance, 0\/1/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Keep editing your photos' });
    expect(await within(dialog).findByRole('link', { name: /View plans/ })).toBeVisible();
    expect(within(dialog).queryByRole('button', { name: /Get this edit/ })).toBeNull();
  });
  it('prepares an oversized original within Studio limits and reports the resulting dimensions', async () => {
    const original = new Blob(['original'], { type: 'image/jpeg' });
    original.slice = vi.fn(() => ({ arrayBuffer: () => Promise.resolve(new Uint8Array([255,216,255]).buffer) }) as unknown as Blob);
    const bitmap = { width: 4000, height: 4000, close: vi.fn() };
    vi.stubGlobal('createImageBitmap', vi.fn(async () => bitmap));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ fillRect: vi.fn(), drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(cb => cb(new Blob(['jpeg'], { type: 'image/jpeg' })));
    try {
      const result = await prepareStudioPhoto(original, 'House.png', bitmap, { ...fixtures.catalog.uploadConstraints, maxPixels: 4000000, maxFileBytes: 5 }, new AbortController().signal);
      expect(result.size).toBe('2000 × 2000');
      expect(result.file.name).toBe('House.jpg');
      expect(bitmap.close).toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });
  it('keeps an unavailable provider and a subscriber limit distinct from a free offer', async () => {
    catalog.billing = null; catalog.tools[0].quota_exhausted = false;
    await openPreset();
    expect(screen.getByRole('button', { name: 'Preview edit' })).toBeDisabled();
    expect(listingStudioClient.catalog).not.toHaveBeenCalled();
  });
});
