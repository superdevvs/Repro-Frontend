import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, expect, it, vi } from 'vitest';
import type { ShootData } from '@/types/shoots';
import { DeliveryAttachmentsDialog } from '../tabs/media/DeliveryAttachmentsDialog';
import { ShootDownloadCenterDialog } from './ShootDownloadCenterDialog';
import type { DeliveryAttachment } from './shootDeliveryAttachments';

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), save: vi.fn(), refresh: vi.fn() }));
vi.mock('@/services/api', () => ({
  apiClient: { get: mocks.get, post: mocks.post },
  getApiHeaders: () => ({}),
  getImpersonatedUserId: () => null,
}));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: { id: 'signed-in-user' } }) }));
vi.mock('@/hooks/useShootMutationRefresh', () => ({ useShootMutationRefresh: () => mocks.refresh }));
vi.mock('@/utils/shootDownloadTransfer', async importOriginal => ({
  ...await importOriginal<typeof import('@/utils/shootDownloadTransfer')>(),
  saveDownloadBlob: mocks.save,
}));

const row: DeliveryAttachment = {
  id: 11, kind: 'cad_zip', filename: 'drawings.zip', file_size: 200,
  uploaded_at: '2026-12-04T00:00:00Z', released_at: null, can_download: true,
};
const released = { ...row, released_at: '2026-12-04T01:00:00Z' };
const baseUrl = '/shoots/42/delivery-attachments';
const renderView = (component: React.ReactNode) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{component}</QueryClientProvider>,
);

afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('uploads a draft with its own retry key and requires an explicit release', async () => {
  let attachments: DeliveryAttachment[] = [];
  mocks.get.mockImplementation(async () => ({ data: {
    attachments, capabilities: { can_manage: true, allowed_kinds: ['cad_zip', 'commercial_release_pdf'], max_upload_bytes: 1000 },
  } }));
  mocks.post.mockImplementation(async (path: string) => {
    attachments = [path.endsWith('/release') ? released : row];
    return { data: { attachment: attachments[0] } };
  });
  renderView(<DeliveryAttachmentsDialog shootId="42" />);
  fireEvent.click(screen.getByRole('button', { name: 'Delivery attachments' }));
  const file = new File(['test drawing'], 'drawings.zip', { type: 'application/zip' });
  fireEvent.change(await screen.findByLabelText('File'), { target: { files: [file] } });
  fireEvent.click(screen.getByRole('button', { name: 'Upload draft' }));
  const release = await screen.findByRole('button', { name: 'Release to client' });
  expect(mocks.post).toHaveBeenCalledTimes(1);
  const [path, body] = mocks.post.mock.calls[0] as [string, FormData];
  expect(path).toBe(baseUrl);
  expect(body.get('kind')).toBe('cad_zip');
  expect(body.get('file')).toBe(file);
  expect(body.get('idempotency_key')).toMatch(/^[a-f0-9-]{36}$/);
  fireEvent.click(release);
  expect(await screen.findByRole('button', { name: 'Return to draft' })).toBeVisible();
  expect(mocks.post).toHaveBeenLastCalledWith(`${baseUrl}/11/release`);
});

it('opens attachment-only delivery in Download Center and disables a payment-locked attachment', async () => {
  const file = new Blob(['CAD archive']);
  mocks.get.mockImplementation(async (path: string) => path.endsWith('/download') ? { data: file } : { data: {
    attachments: [released, { ...released, id: 12, filename: 'payment-locked.pdf', kind: 'delivery_pdf', can_download: false }, { ...row, id: 13, filename: 'private-draft.zip' }],
    capabilities: { can_manage: false, allowed_kinds: [], max_upload_bytes: 1000 },
  } });
  const shoot = { id: '42', has_released_delivery_attachments: true, files: [] } as ShootData;
  renderView(<ShootDownloadCenterDialog shoot={shoot} open isClient isDownloading={false} downloadStatusMessage=""
    onOpenChange={vi.fn()} onDownloadArchive={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Download drawings.zip' }));
  await waitFor(() => expect(mocks.save).toHaveBeenCalledWith(file, 'drawings.zip'));
  expect(mocks.get).toHaveBeenCalledWith(`${baseUrl}/11/download`, { responseType: 'blob' });
  expect(screen.getByRole('button', { name: 'Download payment-locked.pdf' })).toBeDisabled();
  expect(screen.queryByText('private-draft.zip')).not.toBeInTheDocument();
  expect(screen.queryByText('No downloads available yet')).not.toBeInTheDocument();
});
