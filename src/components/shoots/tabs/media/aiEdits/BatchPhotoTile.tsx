import { useEffect, useState } from 'react';
import { Scan, X } from 'lucide-react';
import { lightboxAiEdits, type BatchPhotoReceipt, type EditJob, type EditTool } from '@/services/lightboxAiEdits';
import { normalizeApiError } from '@/services/apiError';
import type { MediaFile } from '@/hooks/useShootFiles';
import type { BatchSource } from './batchEditPlan';
import { jobLabel } from './editLabels';

type Props = {
  file: MediaFile; path: string; stackKey: string; image: string; tool?: EditTool; marked: boolean;
  receipt?: BatchPhotoReceipt; locked: boolean; refreshKey: number;
  onSource: (id: string, source: BatchSource) => void; remove: () => void; mark: () => void; open: (job?: EditJob) => void;
};
export function BatchPhotoTile({ file, path, stackKey, image, tool, marked, receipt, locked, refreshKey, onSource, remove, mark, open }: Props) {
  const [source, setSource] = useState<BatchSource>({});
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function read() {
      try {
        const catalog = await lightboxAiEdits.catalog(path, undefined, stackKey ? stackKey.split(',').map(Number) : [], controller.signal);
        if (controller.signal.aborted) return;
        const next = { catalog };
        setSource(next); onSource(file.id, next);
        const job = receipt && catalog.jobs.find(item => item.id === receipt.job_id);
        if (['pending', 'queued', 'classifying', 'processing', 'detecting'].includes(catalog.scene.status) ||
            (receipt && (!job || ['queued','processing','reconciling','publishing'].includes(job.status)))) timer = setTimeout(read, 4000);
      } catch (error) {
        if (controller.signal.aborted) return;
        const next = { error: normalizeApiError(error).message };
        setSource(next); onSource(file.id, next);
      }
    }
    void read();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [file.id, file.content_version, path, stackKey, refreshKey, receipt, onSource]);
  const job = receipt && source.catalog?.jobs.find(entry => entry.id === receipt.job_id);
  const eligible = tool && source.catalog?.scene.tools.includes(tool);
  const needsMark = tool && ['declutter', 'virtual-staging', 'green-grass', 'sky-replacement'].includes(tool);
  return <li className="ai-batch-tile">
    <div className="ai-batch-art">{image && <img src={image} alt="" loading="lazy" />}
      {!receipt && <button type="button" disabled={locked} onClick={remove} aria-label={'Remove ' + file.filename + ' from selection'}><X aria-hidden /></button>}
    </div>
    <strong title={file.filename}>{file.filename}</strong>
    {receipt ? <>
      {!job?.has_preview && <small role="status">{source.error || job?.error || (job ? jobLabel(job) : 'Queued')}</small>}
      <button type="button" onClick={() => open(job?.has_preview ? job : undefined)}>{job?.has_preview ? 'View edited' : 'Open photo'}</button>
    </>
      : source.error ? <small role="status">{source.error}</small>
      : !source.catalog ? <small>Checking photo…</small>
      : tool && !eligible ? <small>Preset unavailable</small>
      : needsMark ? <button type="button" disabled={locked} onClick={mark}><Scan aria-hidden />{marked ? 'Change area' : 'Mark area'}</button> : null}
  </li>;
}
