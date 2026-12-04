import { Download, Paperclip } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { InlineSpinner } from '@/components/ui/inline-spinner';
import { formatFileSize } from '../tabs/tours/iguideOfflinePackage';
import { DELIVERY_ATTACHMENT_KINDS, downloadDeliveryAttachment, useDeliveryAttachments } from './shootDeliveryAttachments';

export function DeliveryAttachmentDownloads({ shootId, busy, activeDownload, onDownload }: {
  shootId: string;
  busy: boolean;
  activeDownload: string | null;
  onDownload: (key: string, action: () => Promise<void>) => void;
}) {
  const list = useDeliveryAttachments(shootId, true);
  const files = list.data?.attachments.filter(file => file.released_at) ?? [];
  return <section aria-label="Delivery attachments" className="min-w-0 rounded-lg border border-border bg-muted/20 p-3">
    <h3 className="mb-3 flex items-center gap-2 font-semibold"><Paperclip className="h-4 w-4 text-primary" aria-hidden="true" />Delivery attachments</h3>
    {list.isPending && <p role="status" className="text-sm text-muted-foreground">Loading attachments…</p>}
    {list.isError && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <span>Could not load delivery attachments.</span>
      <Button size="sm" variant="outline" onClick={() => void list.refetch()}>Try again</Button>
    </div>}
    {list.isSuccess && files.length === 0 && <p className="text-sm text-muted-foreground">No released attachments are available.</p>}
    {files.length > 0 && <ul className="space-y-2">{files.map(file => {
      const key = `attachment-${file.id}`;
      return <li key={file.id} className="flex items-center justify-between gap-2 rounded-md border border-border bg-background/70 px-3 py-2">
        <div className="min-w-0">
          <p className="break-all text-sm font-medium">{file.filename}</p>
          <p className="text-xs text-muted-foreground">{DELIVERY_ATTACHMENT_KINDS[file.kind].label} · {formatFileSize(file.file_size)}</p>
          {!file.can_download && <p className="text-xs text-muted-foreground">Payment required</p>}
        </div>
        <Button size="icon" variant="outline" className="h-8 w-8 shrink-0" aria-label={`Download ${file.filename}`}
          aria-busy={activeDownload === key} disabled={busy || !file.can_download}
          onClick={() => onDownload(key, () => downloadDeliveryAttachment(shootId, file))}>
          {activeDownload === key ? <InlineSpinner className="h-3.5 w-3.5" aria-hidden="true" /> : <Download className="h-3.5 w-3.5" aria-hidden="true" />}
        </Button>
      </li>;
    })}</ul>}
  </section>;
}
