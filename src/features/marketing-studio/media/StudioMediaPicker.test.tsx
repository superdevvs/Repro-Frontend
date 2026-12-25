import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { StudioMediaProvider, studioMediaFiles, useStudioMedia, type OpenMediaOptions } from './index';
import { restoreMedia, savedRefs } from './mediaApi';

const auth = vi.hoisted(() => ({ user: { id: 44, role: 'client', isActive: true }, isImpersonating: false }));
const calls = vi.hoisted(() => ({ get: vi.fn(), upload: vi.fn(), asset: vi.fn() }));
vi.mock('@/services/api', () => ({ apiClient: { get: calls.get } }));
vi.mock('../social/studioApi', () => ({ studio: calls }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => auth }));
const a = 'f' + 'a'.repeat(43);
const b = 'f' + 'b'.repeat(43);
const listing = {
  id: 'l' + 'y'.repeat(43), shootId: 76, address: '1 Main Street', assetCount: 2,
  assets: [a, b].map((id, i) => ({ id, fileId: i + 21, mime: 'image/jpeg', name: ['Kitchen', 'Garden'][i], thumbnail: '/tiny.jpg', preview: '/web.jpg' })),
};
const key = 'marketing-studio:media:v1:44:client';
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
function Consumer({ options }: { options: OpenMediaOptions }) {
  const { openMedia, selection, restoring } = useStudioMedia();
  return <><button onClick={() => openMedia(options)}>Browse</button>
    <output>{restoring ? 'Restoring' : selection.map(item => item.name).join(',')}</output></>;
}
function page(options: OpenMediaOptions = {}) {
  return <QueryClientProvider client={queryClient}>
    <StudioMediaProvider><Consumer options={options} /></StudioMediaProvider>
  </QueryClientProvider>;
}
beforeEach(() => {
  localStorage.clear(); vi.clearAllMocks(); auth.user.role = 'client'; auth.isImpersonating = false;
  calls.upload.mockReset();
  calls.get.mockReset().mockResolvedValue({ data: { listings: [listing], hasMore: false } });
  calls.asset.mockResolvedValue(new Blob(['JPEG'], { type: 'image/jpeg' }));
});
afterEach(() => { cleanup(); queryClient.clear(); vi.unstubAllGlobals(); });

describe('Studio media picker', () => {
  it('gates the minimum, orders and restores a shoot selection without storing private media URLs', async () => {
    const onApply = vi.fn();
    const view = render(page({ min: 2, onApply }));
    fireEvent.click(screen.getByText('Browse'));
    fireEvent.click(await screen.findByRole('button', { name: 'Select Kitchen' }));
    expect(screen.getByRole('button', { name: 'Select 1 more' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Select Garden' }));
    fireEvent.click(screen.getByRole('button', { name: '2 selected' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move earlier Garden' }));
    fireEvent.click(screen.getByRole('button', { name: 'Use selected photos' }));
    await waitFor(() => expect(onApply).toHaveBeenCalledTimes(1));
    expect(onApply.mock.calls[0][0][0]).toMatchObject({ listingId: listing.id, fileId: 22, shootId: 76 });
    expect(localStorage.getItem(key)).not.toContain('web.jpg');
    expect(savedRefs(key)).toEqual([{ id: b, shootId: 76 }, { id: a, shootId: 76 }]);
    view.unmount();
    render(page());
    expect(await screen.findByText('Garden,Kitchen')).toBeInTheDocument();
    expect(calls.get).toHaveBeenLastCalledWith('/marketing-studio/media', expect.objectContaining({ params: { shoots: [76] } }));
  });

  it('limits staff filters and scopes new selections by role', async () => {
    localStorage.setItem(key, JSON.stringify([{ id: a, shootId: 76 }]));
    const view = render(page());
    expect(await screen.findByText('Kitchen')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Browse'));
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    expect(screen.queryByLabelText('Client')).toBeNull();
    auth.user.role = 'editing_manager';
    view.rerender(page());
    expect(screen.queryByText('Kitchen')).toBeNull();
    fireEvent.click(screen.getByText('Browse'));
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    fireEvent.change(screen.getByLabelText('Client'), { target: { value: 'Taylor' } });
    await waitFor(() => expect(calls.get).toHaveBeenLastCalledWith('/marketing-studio/media', expect.objectContaining({
      params: expect.objectContaining({ client: 'Taylor' }),
    })));
    auth.isImpersonating = true;
    view.rerender(page());
    fireEvent.click(screen.getByText('Browse'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('discards references missing from the freshly authorized shoot', async () => {
    const result = await restoreMedia([{ id: 'withdrawn', shootId: 76 }, { id: a, shootId: 76 }], vi.fn(), new AbortController().signal);
    expect(result.map(photo => photo.fileId)).toEqual([21]);
    const [file] = await studioMediaFiles(result);
    expect(file.type).toBe('image/jpeg');
    expect(file.name).toBe('Kitchen');
  });

  it('prevents a stale shoot tap while filtering and recovers from no matches', async () => {
    render(page());
    fireEvent.click(screen.getByText('Browse'));
    const stale = await screen.findByRole('button', { name: /1 Main Street/ });
    const search = screen.getByRole('searchbox', { name: 'Search shoots' });
    calls.get.mockResolvedValueOnce({ data: { listings: [], hasMore: false } });
    fireEvent.change(search, { target: { value: 'no matches' } });
    // Simulate tapping the previous result before the 275 ms debounce expires.
    if (stale.isConnected) fireEvent.click(stale);
    expect(search.closest('[data-phase]')).toHaveAttribute('data-phase', 'browse');
    expect(stale).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Select Kitchen' })).toBeNull();
    await screen.findByText('No released photos match this search.');
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    fireEvent.click(await screen.findByRole('button', { name: /1 Main Street/ }));
    expect(search.closest('[data-phase]')).toHaveAttribute('data-phase', 'photos');
    expect(screen.getByRole('button', { name: 'Select Kitchen' })).toBeEnabled();
  });

  it.each([1, 2])('keeps the latest selection when a delayed upload finishes with a limit of %i', async max => {
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = vi.fn(() => 'blob:private');
      static revokeObjectURL = vi.fn();
    });
    const file = new File(['image'], 'later.png', { type: 'image/png' });
    const id = '69a20dca-33a8-47d3-b3ea-ffc3e7e50c92';
    let complete!: () => void;
    calls.upload.mockReturnValueOnce(new Promise(resolve => {
      complete = () => resolve({ id, name: file.name, mime: file.type });
    }));
    const onApply = vi.fn();
    render(page({ max, onApply }));
    fireEvent.click(screen.getByText('Browse'));
    fireEvent.click(await screen.findByRole('button', { name: 'Select Kitchen' }));
    fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [file] } });
    expect(screen.getByText('Uploading later.png')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'My shoots' }));
    fireEvent.click(await screen.findByRole('button', { name: /1 Main Street/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Select Garden' }));
    await act(async () => { complete(); });
    const use = screen.getByRole('button', { name: max === 1 ? 'Use photo' : 'Use selected photos' });
    expect(use).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Uploads' }));
    expect(screen.getByRole('button', { name: /later\.png$/, pressed: false })).toBeInTheDocument();
    expect(screen.getByText(/kept your newer selection/i)).toBeInTheDocument();
    fireEvent.click(use);
    await waitFor(() => expect(onApply).toHaveBeenCalledTimes(1));
    expect(savedRefs(key)).toEqual((max === 1 ? [b] : [a, b]).map(id => ({ id, shootId: 76 })));
    expect(calls.upload).toHaveBeenCalledTimes(1);
  });

  it('keeps clear and cancel available after upload failure and aborts an in-progress retry', async () => {
    const file = new File(['image'], 'retry.png', { type: 'image/png' });
    calls.upload.mockRejectedValueOnce(new Error('Offline')).mockReturnValueOnce(new Promise(() => {}));
    const onApply = vi.fn();
    render(page({ max: 2, onApply }));
    fireEvent.click(screen.getByText('Browse'));
    fireEvent.click(await screen.findByRole('button', { name: 'Select Kitchen' }));
    const send = () => fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [file] } });
    send();
    await screen.findByText(/Some photos could not be added/);
    fireEvent.click(screen.getByRole('button', { name: '1 selected' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(screen.getByRole('button', { name: 'Use selected photos' })).toBeDisabled();
    send();
    expect(screen.getByText('Uploading retry.png')).toBeInTheDocument();
    const signal = calls.upload.mock.calls[1][1] as AbortSignal;
    fireEvent.click(screen.getByRole('button', { name: 'Close media picker' }));
    expect(signal.aborted).toBe(true);
    expect(onApply).not.toHaveBeenCalled();
    expect(savedRefs(key)).toEqual([]);
  });

  it('accepts an image upload with the server asset id and the original File', async () => {
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = vi.fn(() => 'blob:private');
      static revokeObjectURL = vi.fn();
    });
    const file = new File(['image'], 'test.png', { type: 'image/png' });
    const onApply = vi.fn();
    const id = '69a20dca-33a8-47d3-b3ea-ffc3e7e50c92';
    calls.upload.mockResolvedValue({ id, name: file.name, mime: file.type });
    render(page({ tab: 'uploads', onApply }));
    fireEvent.click(screen.getByText('Browse'));
    fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [file] } });
    await screen.findByText('test.png');
    fireEvent.click(screen.getByRole('button', { name: 'Use selected photos' }));
    await waitFor(() => expect(onApply).toHaveBeenCalledTimes(1));
    expect(onApply.mock.calls[0][0][0]).toMatchObject({ id, file });
    expect(savedRefs(key)).toEqual([{ id }]);
  });
});
