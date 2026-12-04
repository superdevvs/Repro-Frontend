import { useId, useRef, useState } from 'react';
import { Download, Paperclip, Upload } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { useShootMutationRefresh } from '@/hooks/useShootMutationRefresh';
import { apiClient } from '@/services/api';
import { normalizeApiError } from '@/services/apiError';
import { formatFileSize } from '../tours/iguideOfflinePackage';
import {
  DELIVERY_ATTACHMENT_KINDS, deliveryAttachmentPath, downloadDeliveryAttachment, useDeliveryAttachments,
  type DeliveryAttachment, type DeliveryAttachmentKind,
} from '../../details/shootDeliveryAttachments';

export function DeliveryAttachmentsDialog({ shootId, placement = 'media' }: { shootId: string; placement?: 'overview' | 'media' }) {
  const [open, setOpen] = useState(false);
  const inOverview = placement === 'overview';
  const TriggerIcon = inOverview ? Upload : Paperclip;
  return <>
    <Button type="button" size="sm" variant={inOverview ? 'outline' : 'ghost'} aria-haspopup="dialog"
      className={inOverview ? 'h-11 gap-1.5 px-2 text-xs md:h-8' : 'h-8 gap-2'} onClick={() => setOpen(true)}>
      <TriggerIcon className="h-4 w-4" aria-hidden="true" />{inOverview ? 'Upload file' : 'Delivery attachments'}
    </Button>
    {open && <ManageDeliveryAttachments shootId={shootId} onClose={() => setOpen(false)} />}
  </>;
}

function ManageDeliveryAttachments({ shootId, onClose }: { shootId: string; onClose: () => void }) {
  const id = useId();
  const [selectedKind, setSelectedKind] = useState<DeliveryAttachmentKind | null>(null);
  const [selection, setSelection] = useState<{ file: File; key: string } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const requestActive = useRef(false);
  const [removeDraft, setRemoveDraft] = useState<DeliveryAttachment | null>(null);
  const [error, setError] = useState('');
  const list = useDeliveryAttachments(shootId, true);
  const refresh = useShootMutationRefresh();
  const capabilities = list.data?.capabilities;
  const kinds = capabilities?.allowed_kinds ?? [];
  const kind = selectedKind && kinds.includes(selectedKind) ? selectedKind : kinds[0];

  const run = async (action: () => Promise<void>) => {
    if (requestActive.current) return;
    requestActive.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (cause) {
      const apiError = normalizeApiError(cause);
      setError(Object.values(apiError.errors ?? {}).flat()[0] ?? apiError.message);
    } finally {
      requestActive.current = false;
      setBusy(false);
      setProgress(null);
    }
  };

  const refreshFiles = () => {
    void list.refetch();
    refresh(shootId);
  };

  const upload = () => void run(async () => {
    if (!selection || !kind || !capabilities?.can_manage) return;
    const { file, key } = selection;
    if (!file.name.toLowerCase().endsWith(DELIVERY_ATTACHMENT_KINDS[kind].extension)) {
      setError(`Choose a ${DELIVERY_ATTACHMENT_KINDS[kind].extension} file for this attachment type.`);
      return;
    }
    if (file.size > capabilities.max_upload_bytes) {
      setError(`Choose a file up to ${formatFileSize(capabilities.max_upload_bytes)}.`);
      return;
    }
    const body = new FormData();
    body.append('kind', kind);
    body.append('file', file);
    body.append('idempotency_key', key);
    setProgress(0);
    await apiClient.post(deliveryAttachmentPath(shootId), body, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: event => setProgress(Math.min(100, Math.round(event.loaded / (event.total || file.size || 1) * 100))),
    });
    setSelection(null);
    refreshFiles();
  });

  const changeRelease = (attachment: DeliveryAttachment) => void run(async () => {
    const path = `${deliveryAttachmentPath(shootId, attachment.id)}/release`;
    if (attachment.released_at) await apiClient.delete(path);
    else await apiClient.post(path);
    refreshFiles();
  });

  const deleteDraft = (attachment: DeliveryAttachment) => void run(async () => {
    await apiClient.delete(deliveryAttachmentPath(shootId, attachment.id));
    refreshFiles();
  });

  return <>
    <Dialog open onOpenChange={value => { if (!value && !busy) onClose(); }}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Delivery attachments</DialogTitle>
          <DialogDescription>Upload files as drafts, then release them to the client.</DialogDescription>
        </DialogHeader>
        {list.isPending && <p role="status" className="text-sm text-muted-foreground">Loading attachments…</p>}
        {list.isError && <div role="alert" className="flex items-center justify-between gap-2 text-sm">
          <span>{normalizeApiError(list.error).message}</span>
          <Button variant="outline" size="sm" onClick={() => void list.refetch()}>Try again</Button>
        </div>}
        {capabilities?.can_manage && kind && <form className="space-y-3 rounded-lg border p-3" onSubmit={event => { event.preventDefault(); upload(); }}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-kind`}>Attachment type</Label>
              <select id={`${id}-kind`} className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={kind} disabled={busy}
                onChange={event => { setSelectedKind(event.target.value as DeliveryAttachmentKind); setSelection(null); setError(''); }}>
                {kinds.map(value => <option key={value} value={value}>{DELIVERY_ATTACHMENT_KINDS[value].label}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-file`}>File</Label>
              <Input id={`${id}-file`} type="file" accept={DELIVERY_ATTACHMENT_KINDS[kind].extension} disabled={busy}
                onChange={event => {
                  const file = event.currentTarget.files?.[0];
                  setSelection(file ? { file, key: crypto.randomUUID() } : null);
                  setError('');
                  event.currentTarget.value = '';
                }} />
            </div>
          </div>
          {selection && <p className="break-all text-sm">{selection.file.name} · {formatFileSize(selection.file.size)}</p>}
          {progress !== null && <>
            <Progress value={progress} aria-label="Attachment upload progress" />
            <p role="status" className="text-sm text-muted-foreground">{progress < 100 ? 'Uploading…' : 'Checking file…'}</p>
          </>}
          <Button type="submit" size="sm" disabled={busy || !selection} className="gap-2">
            <Upload className="h-4 w-4" aria-hidden="true" />Upload draft
          </Button>
        </form>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {list.data && (list.data.attachments.length ? <ul aria-label="Attachments" className="space-y-2">
          {list.data.attachments.map(attachment => <li key={attachment.id} className="flex flex-wrap items-center gap-2 rounded-lg border p-3">
            <div className="min-w-0 grow">
              <p className="break-all text-sm font-medium">{attachment.filename}</p>
              <p className="text-xs text-muted-foreground">{DELIVERY_ATTACHMENT_KINDS[attachment.kind].label} · {formatFileSize(attachment.file_size)} · {attachment.released_at ? 'Released' : 'Draft'}</p>
            </div>
            {attachment.can_download && <Button size="icon" variant="ghost" disabled={busy} aria-label={`Download ${attachment.filename}`}
              onClick={() => void run(() => downloadDeliveryAttachment(shootId, attachment))}>
              <Download className="h-4 w-4" aria-hidden="true" />
            </Button>}
            {capabilities?.can_manage && <>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => changeRelease(attachment)}>
                {attachment.released_at ? 'Return to draft' : 'Release to client'}
              </Button>
              {!attachment.released_at && <Button size="sm" variant="ghost" disabled={busy} onClick={() => setRemoveDraft(attachment)}>Remove draft</Button>}
            </>}
          </li>)}
        </ul> : <p className="text-sm text-muted-foreground">No attachments yet.</p>)}
      </DialogContent>
    </Dialog>
    <AlertDialog open={removeDraft !== null} onOpenChange={value => { if (!value) setRemoveDraft(null); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove draft?</AlertDialogTitle>
          <AlertDialogDescription className="break-all">{removeDraft?.filename} will be removed from this shoot.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => { if (removeDraft) deleteDraft(removeDraft); }}>Remove draft</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>;
}
