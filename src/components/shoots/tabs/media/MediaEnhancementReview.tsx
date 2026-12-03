import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { mediaEnhancement, type EnhancementState } from '@/services/mediaEnhancement';
import { normalizeApiError } from '@/services/apiError';
import { saveDownloadBlob } from '@/utils/shootDownloadTransfer';
import { EnhancementVideoComparison } from './EnhancementVideoComparison';
import { reviewPhotoFrame } from './reviewPhotoFrame';

type Props = {
  path: string;
  state: EnhancementState;
  original: string;
  originalAspect?: number;
  filename: string;
  busy: boolean;
  onClose: () => void;
  onApply: (id: number) => Promise<void>;
  onVersions: () => void;
};

export function MediaEnhancementReview({ path, state, original, originalAspect, filename, busy, onClose, onApply, onVersions }: Props) {
  const job = state.job!;
  const [preview, setPreview] = useState('');
  const [revision, setRevision] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [split, setSplit] = useState(50);
  const [comparing, setComparing] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [originalFailed, setOriginalFailed] = useState(false);
  const [previewDecoded, setPreviewDecoded] = useState(false);
  const [aspect, setAspect] = useState(originalAspect);
  const [sourceAspect, setSourceAspect] = useState(originalAspect);
  const review = useRef<HTMLElement>(null);
  useEffect(() => { review.current?.focus({ preventScroll: true }); }, []);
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
  const issue = error || loadError || job.error;
  const status = saving ? 'Preparing the full-resolution result…'
    : !previewDecoded ? 'Loading preview…'
    : job.status === 'applied' ? (state.destination === 'version' ? 'Sent to Versions.' : 'Your private download is ready.')
    : state.destination === 'private' ? 'Save a private, full-resolution copy.' : 'Send the full-resolution edit to Versions.';
  return <section ref={review} className="media-enhance-review" tabIndex={-1} aria-label="Review enhancement">
      <div className={state.kind === 'photo' ? 'media-enhance-compare media-review-frame' : 'media-enhance-compare'}
        {...(state.kind === 'photo' ? reviewPhotoFrame(aspect, sourceAspect)
          : { style: aspect ? { width: `min(100cqw, ${aspect * 100}cqh)`, aspectRatio: aspect } : undefined })}>
        {state.kind === 'photo' && comparing && canCompare && <img src={original} alt="Original photo" onLoad={event => {
          const { naturalWidth, naturalHeight } = event.currentTarget;
          if (naturalHeight) setSourceAspect(naturalWidth / naturalHeight);
        }} onError={() => setOriginalFailed(true)} />}
        {preview && !loadError && (state.kind === 'video' ? <EnhancementVideoComparison original={original} preview={preview} onReady={() => setPreviewDecoded(true)} onError={() => setLoadError('The enhanced video could not be played.')} />
          : <>
            <img src={preview} alt="Enhanced preview" style={{ clipPath: comparing && canCompare ? `inset(0 0 0 ${split}%)` : undefined }} onLoad={event => {
              const img = event.currentTarget;
              if (img.naturalHeight) setAspect(img.naturalWidth / img.naturalHeight);
              setPreviewDecoded(true);
            }} onError={() => setLoadError('The enhanced preview could not be displayed.')} />
            {comparing && canCompare && <><span className="media-enhance-divider" style={{ left: split + '%' }} /><input type="range" min="0" max="100" value={split} aria-label="Original photo visible" aria-valuetext={split + '% original'} onChange={event => setSplit(Number(event.target.value))} /><span className="media-enhance-side">Original</span></>}
            <span className="media-enhance-side media-enhance-after">Enhanced</span>
          </>)}
      </div>
      <div className="media-enhance-review-actions" role="group" aria-label="Enhancement actions">
        {issue ? <p role="alert">{issue}</p> : <p role="status">{status}</p>}
        {state.kind === 'photo' && canCompare && previewDecoded && !loadError && <Button type="button" variant="ghost" aria-pressed={comparing} onClick={() => setComparing(value => !value)}>Compare original</Button>}
        <Button type="button" variant="ghost" onClick={onClose}>Close review</Button>
        {loadError && <Button type="button" variant="outline" onClick={() => setRevision(n => n + 1)}>Reload preview</Button>}
        {!loadError && (state.can_apply || job.status === 'applied' || saving) && <Button className="media-enhance-apply" onClick={() => void save()} disabled={saving || downloading || (job.status !== 'applied' && !previewDecoded)}>{saving ? 'Preparing…' : downloading ? 'Downloading…' : actionLabel}</Button>}
      </div>
  </section>;
}
