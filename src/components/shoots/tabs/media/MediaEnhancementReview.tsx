import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { mediaEnhancement, type EnhancementState } from '@/services/mediaEnhancement';
import { normalizeApiError } from '@/services/apiError';
import { saveDownloadBlob } from '@/utils/shootDownloadTransfer';
import { EnhancementVideoComparison } from './EnhancementVideoComparison';

type Props = {
  path: string;
  state: EnhancementState;
  original: string;
  filename: string;
  busy: boolean;
  onClose: () => void;
  onApply: (id: number) => Promise<void>;
  onVersions: () => void;
};

export function MediaEnhancementReview({ path, state, original, filename, busy, onClose, onApply, onVersions }: Props) {
  const job = state.job!;
  const [preview, setPreview] = useState('');
  const [revision, setRevision] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [split, setSplit] = useState(50);
  const [downloading, setDownloading] = useState(false);
  const [originalFailed, setOriginalFailed] = useState(false);
  const [previewDecoded, setPreviewDecoded] = useState(false);
  const [aspect, setAspect] = useState<number>();
  useEffect(() => {
    const controller = new AbortController();
    let url = '';
    setPreview('');
    setLoadError('');
    setPreviewDecoded(false);
    void mediaEnhancement.file(path, job.id, 'preview', controller.signal).then(blob => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setPreview(url);
    }).catch(cause => {
      if (!controller.signal.aborted) setLoadError(normalizeApiError(cause).message);
    });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [path, job.id, revision]);

  const save = async () => {
    setError('');
    try {
      if (job.status === 'applied' && state.destination === 'version') { onVersions(); return; }
      if (job.status === 'applied') {
        setDownloading(true);
        const blob = await mediaEnhancement.file(path, job.id, 'download');
        saveDownloadBlob(blob, filename.replace(/\.[^.]+$/, '') + (state.kind === 'photo' ? '-enhanced.jpg' : '-enhanced.mp4'));
      } else { await onApply(job.id); }
    } catch (cause) { setError(normalizeApiError(cause).message); }
    finally { setDownloading(false); }
  };
  const saving = busy || job.status === 'applying';
  const actionLabel = job.status === 'applied'
    ? (state.destination === 'version' ? 'Open Versions' : 'Download enhancement')
    : (state.destination === 'version' ? 'Use in Versions' : `Save enhanced ${state.kind}`);
  const canCompare = Boolean(original) && !originalFailed;
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="media-enhance-review" onKeyDown={event => event.stopPropagation()} onEscapeKeyDown={event => event.stopPropagation()}>
      <DialogHeader><DialogTitle>Review enhancement</DialogTitle><DialogDescription>{filename}</DialogDescription></DialogHeader>
      <div className="media-enhance-compare" style={aspect ? { aspectRatio: aspect, height: 'auto' } : undefined}>
        {loadError ? <div className="media-enhance-message" role="alert">{loadError}<Button variant="outline" onClick={() => setRevision(n => n + 1)}>Reload preview</Button></div>
          : preview && state.kind === 'video' ? <EnhancementVideoComparison original={original} preview={preview} onReady={() => setPreviewDecoded(true)} onError={() => setLoadError('The enhanced video could not be played.')} />
          : preview ? <>
            {canCompare && <img src={original} alt="Original photo" onError={() => setOriginalFailed(true)} />}
            <img src={preview} alt="Enhanced preview" style={{ clipPath: canCompare ? `inset(0 0 0 ${split}%)` : undefined }} onLoad={event => {
              const img = event.currentTarget;
              if (img.naturalHeight) setAspect(img.naturalWidth / img.naturalHeight);
              setPreviewDecoded(true);
            }} onError={() => setLoadError('The enhanced preview could not be displayed.')} />
            {canCompare && <><span className="media-enhance-divider" style={{ left: split + '%' }} /><input type="range" min="0" max="100" value={split} aria-label="Original photo visible" aria-valuetext={split + '% original'} onChange={event => setSplit(Number(event.target.value))} /><span className="media-enhance-side">Original</span></>}
            <span className="media-enhance-side media-enhance-after">Enhanced</span>
          </> : <div className="media-enhance-message" role="status">Loading preview…</div>}
      </div>
      {error && <p role="alert">{error}</p>}
      {job.error && <p role="status">{job.error}</p>}
      <div className="media-enhance-review-actions">
        <p role="status">{saving ? 'Preparing the full-resolution result…' : job.status === 'applied' ? (state.destination === 'version' ? 'Sent to Versions.' : 'Your private download is ready.') : state.destination === 'private' ? 'Save a private, full-resolution copy.' : 'Send the full-resolution edit to Versions.'}</p>
        <Button type="button" variant="ghost" onClick={onClose}>Close review</Button>
        {(state.can_apply || job.status === 'applied' || saving) && <Button onClick={() => void save()} disabled={saving || downloading || (job.status !== 'applied' && !previewDecoded)}>{saving ? 'Preparing…' : downloading ? 'Downloading…' : actionLabel}</Button>}
      </div>
    </DialogContent>
  </Dialog>;
}
