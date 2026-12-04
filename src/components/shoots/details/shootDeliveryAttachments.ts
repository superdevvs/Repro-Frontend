import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/components/auth/AuthProvider';
import { apiClient, getApiHeaders, getImpersonatedUserId } from '@/services/api';
import { canStreamArchiveToDisk, chooseDownloadStreamFile, fetchApiDownload, MAX_BUFFERED_ARCHIVE_BYTES, saveDownloadBlob } from '@/utils/shootDownloadTransfer';

export type DeliveryAttachmentKind = 'cad_zip' | 'delivery_pdf' | 'commercial_release_pdf';

export type DeliveryAttachment = {
  id: number;
  kind: DeliveryAttachmentKind;
  filename: string;
  file_size: number;
  uploaded_at: string;
  released_at: string | null;
  can_download: boolean;
};

type AttachmentList = {
  attachments: DeliveryAttachment[];
  capabilities: {
    can_manage: boolean;
    allowed_kinds: DeliveryAttachmentKind[];
    max_upload_bytes: number;
  };
};

export const DELIVERY_ATTACHMENT_KINDS = {
  cad_zip: { label: 'CAD package', extension: '.zip' },
  delivery_pdf: { label: 'Delivery PDF', extension: '.pdf' },
  commercial_release_pdf: { label: 'Commercial release', extension: '.pdf' },
} satisfies Record<DeliveryAttachmentKind, { label: string; extension: string }>;

export const canManageDeliveryAttachments = (role: string, isClient: boolean) =>
  !isClient && ['admin', 'superadmin', 'super_admin', 'editing_manager'].includes(role.toLowerCase());

export const deliveryAttachmentPath = (shootId: string | number, attachmentId?: number) =>
  `/shoots/${shootId}/delivery-attachments${attachmentId === undefined ? '' : `/${attachmentId}`}`;

export const useDeliveryAttachments = (shootId: string, enabled: boolean) => {
  const { user, role, originalUser } = useAuth();
  return useQuery({
    queryKey: ['shoot-delivery-attachments', shootId, user?.id, role ?? user?.role, originalUser?.id, getImpersonatedUserId()],
    enabled: enabled && Boolean(user?.id),
    retry: false,
    staleTime: 0,
    queryFn: async ({ signal }) => (await apiClient.get<AttachmentList>(deliveryAttachmentPath(shootId), { signal })).data,
  });
};

export const downloadDeliveryAttachment = async (shootId: string, attachment: DeliveryAttachment) => {
  const path = `${deliveryAttachmentPath(shootId, attachment.id)}/download`;
  if (attachment.file_size > MAX_BUFFERED_ARCHIVE_BYTES && canStreamArchiveToDisk()) {
    const handle = await chooseDownloadStreamFile(attachment.filename).catch((error: unknown) => {
      if (error instanceof DOMException && error.name === 'AbortError') return null;
      throw error;
    });
    if (!handle) return;
    const response = await fetchApiDownload(apiClient.getUri({ url: path }), getApiHeaders());
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      throw new Error('The attachment is no longer available to download.');
    }
    const writable = await handle.createWritable();
    await response.body.pipeTo(writable);
    return;
  }
  const response = await apiClient.get<Blob>(path, { responseType: 'blob' });
  saveDownloadBlob(response.data, attachment.filename);
};
