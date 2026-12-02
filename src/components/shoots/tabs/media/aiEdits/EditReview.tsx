import { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, Download, Loader2, X } from 'lucide-react';
import { currentRecipe, editLabels, lightboxAiEdits, type EditJob } from '@/services/lightboxAiEdits';
import { normalizeApiError } from '@/services/apiError';
import { saveDownloadBlob } from '@/utils/shootDownloadTransfer';
import type { LightboxAiSession } from './useLightboxAiEdits';

import { useEditPreview } from './useEditPreview';

export function EditReview({ session, job, original, filename, close, configure, onUpdated }: {
  session: LightboxAiSession; job: EditJob; original: string; filename: string;
  close: () => void; configure: () => void; onUpdated: () => void;
}) {
  const [compare, setCompare] = useState(false);
  const [reload, setReload] = useState(0);
  const [decoded, setDecoded] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);
  const root = useRef<HTMLElement>(null);
  useEffect(() => { root.current?.focus({ preventScroll: true }); }, []);
  const preview = useEditPreview(session.path!, job.id, reload);
  const before = useEditPreview(session.path!, compare ? (job.has_original ? job.id : job.parent_id) : null, reload, job.has_original ? 'original' : 'preview');
  const catalog = session.catalog!;
  const source = catalog.source;
  const originalAvailable = Boolean(job.has_original || job.parent_id || (job.source_version === source.version && original));
  const sourcePhoto = job.has_original || job.parent_id ? before.image : original;
  const showingBefore = compare && originalAvailable;
  const displayed = showingBefore ? sourcePhoto : preview.image;
  const issue = error || session.error || (showingBefore ? before.error : preview.error);
  const isGallery = catalog.destination === 'gallery';
  const sourceSize = source.width && source.height ? source.width + ' × ' + source.height : '';
  const size = job.width && job.height ? job.width + ' × ' + job.height : '';
  const smaller = Boolean(source.width && source.height && job.width && job.height && (source.width > job.width || source.height > job.height));
  const unknownSize = !sourceSize || !size;
  const requiresConsent = smaller || (isGallery && unknownSize);
  const expired = job.status === 'expired';
  const saved = job.status === 'published';
  const date = job.expires_at && new Date(job.expires_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const canGenerate = catalog.tools.some(tool => tool.enabled && tool.remaining > 0);
  const tool = catalog.tools.find(item => item.id === job.tool);
  const changed = async (action: 'publish' | 'undo') => {
    if (await session.update(job, action, confirmed)) { setConfirmed(false); onUpdated(); }
  };
  const download = async () => {
    setDownloading(true); setError('');
    try { saveDownloadBlob(await lightboxAiEdits.image(session.path!, job.id, 'download'), filename.replace(/\.[^.]+$/, '') + '-' + job.tool + '.jpg'); }
    catch (cause) { setError(normalizeApiError(cause).message); }
    finally { setDownloading(false); }
  };
  return <section ref={root} tabIndex={-1} className="ai-edit-review" aria-label="Review AI edit">
    {displayed && <img src={displayed} alt={showingBefore ? 'Before this edit' : editLabels[job.tool] + ' preview'}
      onLoad={() => { if (!showingBefore) setDecoded(true); }} onError={() => setError('The photo could not be displayed.')} />}
    {showingBefore && <span className="ai-review-before">Before this edit</span>}
    <button type="button" className="ai-close-review" onClick={close} aria-label="Close edit review"><X aria-hidden /></button>
    <div className="ai-review-toolbar">
      <div className="ai-review-description"><strong>{editLabels[job.tool]}</strong><span>{[size, job.undone_at ? 'Gallery restored' : saved ? (isGallery ? 'Published to gallery' : 'Saved in Versions') : date ? 'Draft until ' + date : 'Private draft'].filter(Boolean).join(' · ')}</span></div>
      {issue && <p role="alert">{issue} <button type="button" onClick={() => { setError(''); setReload(n => n + 1); }}>Reload preview</button></p>}
      {!decoded && !issue && <p role="status"><Loader2 className="animate-spin" aria-hidden /> Loading preview…</p>}
      {job.status === 'ready' && requiresConsent && <label className="ai-size-warning"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
        <span>{unknownSize ? 'Publish with unverified dimensions.' : 'Use ' + size + ' output. The source is ' + sourceSize + '.'}</span></label>}
      <div className="ai-review-buttons">{originalAvailable && <button type="button" aria-pressed={showingBefore} disabled={!decoded} onClick={() => { setError(''); setCompare(!compare); }}>
        <ArrowLeftRight aria-hidden />{showingBefore ? 'View edited' : 'Compare original'}</button>}
        {job.has_download && <button type="button" disabled={downloading} onClick={() => void download()} aria-label="Download edited photo"><Download aria-hidden /></button>}
        {job.status === 'ready' && <button type="button" className="ai-primary" disabled={!decoded || Boolean(preview.error) || session.busy || (requiresConsent && !confirmed)}
          onClick={() => void changed('publish')}>{isGallery ? 'Publish to gallery' : 'Save to Versions'}</button>}
        {job.can_undo && !job.undone_at && <button type="button" disabled={session.busy} onClick={() => void changed('undo')}>Undo publish</button>}
      </div>
      {!expired && canGenerate && <div className="ai-review-secondary">
        <button type="button" disabled={session.busy || !tool?.enabled || tool.remaining <= 0 || !currentRecipe(job, tool, catalog.scene)}
          onClick={() => { if (session.prepareVariation(job)) configure(); else setError('Reopen the source draft to create another variation.'); }}>Try another variation</button>
        <button type="button" disabled={session.busy} onClick={() => { session.changeParent(job); configure(); }}>Edit this result</button>
      </div>}
    </div>
  </section>;
}
