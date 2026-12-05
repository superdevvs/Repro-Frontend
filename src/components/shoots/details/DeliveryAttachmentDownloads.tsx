import { useEffect, type ReactNode } from 'react';
import { Download, LockKeyhole, Paperclip } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { InlineSpinner } from '@/components/ui/inline-spinner';
import { registerShootDetailRefresh } from '@/realtime/realtimeRefreshBus';
import { formatFileSize } from '../tabs/tours/iguideOfflinePackage';
import { DELIVERY_ATTACHMENT_KINDS, downloadDeliveryAttachment, useDeliveryAttachments } from './shootDeliveryAttachments';

export function DeliveryAttachmentDownloads({
  shootId, busy, activeDownload, onDownload, placement = 'download-center', showReleasedFiles = true, manageAction,
}: {
  shootId: string;
  busy: boolean;
  activeDownload: string | null;
  onDownload: (key: string, action: () => Promise<void>) => void;
  placement?: 'overview' | 'download-center';
  showReleasedFiles?: boolean;
  manageAction?: ReactNode;
}) {
  const list = useDeliveryAttachments(shootId, showReleasedFiles);
  const { refetch } = list;
  const inOverview = placement === 'overview';
  useEffect(() => {
    if (!inOverview || !showReleasedFiles) return;
    return registerShootDetailRefresh(shootId, () => { void refetch(); });
  }, [inOverview, refetch, shootId, showReleasedFiles]);

  const files = showReleasedFiles ? list.data?.attachments.filter(file => file.released_at) ?? [] : [];
  const empty = list.isSuccess && files.length === 0;
  if (inOverview && !manageAction && (!showReleasedFiles || empty)) return null;

  const title = inOverview ? 'Delivery files' : 'Delivery attachments';
  return <section aria-label={title} className={inOverview ? 'min-w-0 rounded-lg border bg-card px-2.5 py-1.5' : 'min-w-0 rounded-lg border border-border bg-muted/20 p-3'}>
    <div className="flex flex-wrap items-center justify-between gap-x-2">
      <h3 className={inOverview ? 'mb-0.5 flex items-center gap-1.5 text-xs font-semibold' : 'mb-3 flex items-center gap-2 font-semibold'}>
        <Paperclip className={inOverview ? 'h-3.5 w-3.5 text-muted-foreground' : 'h-4 w-4 text-primary'} aria-hidden="true" />{title}
      </h3>
      {manageAction}
    </div>
    {showReleasedFiles && list.isPending && <p role="status" className="text-sm text-muted-foreground">Loading attachments…</p>}
    {showReleasedFiles && list.isError && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <span>Could not load delivery attachments.</span>
      <Button size="sm" variant="outline" onClick={() => void refetch()}>Try again</Button>
    </div>}
    {!inOverview && empty && <p className="text-sm text-muted-foreground">No released attachments are available.</p>}
    {files.length > 0 && <ul className={inOverview ? 'divide-y divide-border' : 'space-y-2'}>{files.map(file => {
      const key = `attachment-${file.id}`;
      const ActionIcon = inOverview && !file.can_download ? LockKeyhole : Download;
      return <li key={file.id} className={inOverview ? 'flex items-center justify-between gap-2 py-0.5' : 'flex items-center justify-between gap-2 rounded-md border border-border bg-background/70 px-3 py-2'}>
        <div className="min-w-0">
          <p className={inOverview ? 'line-clamp-2 text-xs font-medium [overflow-wrap:anywhere]' : 'break-words text-sm font-medium [overflow-wrap:anywhere]'} title={inOverview ? file.filename : undefined}>{file.filename}</p>
          <p className={inOverview ? 'text-[11px] text-muted-foreground' : 'text-xs text-muted-foreground'}>
            {DELIVERY_ATTACHMENT_KINDS[file.kind].label} · {formatFileSize(file.file_size)}
            {!file.can_download && <span className={inOverview ? 'ml-1.5 inline-block font-medium' : 'block'}>Payment required</span>}
          </p>
        </div>
        <Button size="icon" variant={inOverview ? 'ghost' : 'outline'}
          className={inOverview ? 'h-11 w-11 shrink-0 md:h-8 md:w-8' : 'h-8 w-8 shrink-0'}
          aria-label={`Download ${file.filename}`}
          aria-busy={activeDownload === key} disabled={busy || !file.can_download}
          onClick={() => onDownload(key, () => downloadDeliveryAttachment(shootId, file))}>
          {activeDownload === key ? <InlineSpinner className="h-3.5 w-3.5" aria-hidden="true" /> : <ActionIcon className="h-3.5 w-3.5" aria-hidden="true" />}
        </Button>
      </li>;
    })}</ul>}
  </section>;
}
