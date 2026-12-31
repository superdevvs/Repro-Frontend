import { SantaVideo } from '@/components/listing-studio/client/SantaVideo';
import { useEffect, useId, useRef, useState } from 'react';
import { ArrowLeftRight, Download, Ellipsis, Loader2, X } from 'lucide-react';
import { useMediaQuery } from '@/hooks/use-media-query';
import { useAuth } from '@/components/auth/AuthProvider';
import { isMarketingRep } from '@/utils/listingStudio';
import { canStartEdit, currentRecipe, editLabels, lightboxAiEdits, editStyleLabel, type EditJob } from '@/services/lightboxAiEdits';
import { normalizeApiError } from '@/services/apiError';
import { saveDownloadBlob } from '@/utils/shootDownloadTransfer';
import type { LightboxAiSession } from './useLightboxAiEdits';

import { useEditPreview } from './useEditPreview';
import { EditComparison } from './EditComparison';
import { reviewPhotoFrame } from '../reviewPhotoFrame';
import './editReviewMobile.css';

export function EditReview({ session, job, original, filename, close, configure, onUpdated }: {
  session: LightboxAiSession; job: EditJob; original: string; filename: string;
  close: () => void; configure: () => void; onUpdated: () => void;
}) {
  const { user, role } = useAuth();
  const privateOnly = isMarketingRep(user?.role ?? role);
  const [compare, setCompare] = useState(false);
  const [reload, setReload] = useState(0);
  const [decoded, setDecoded] = useState(false);
  const [previewAspect, setPreviewAspect] = useState(job.width && job.height ? job.width / job.height : undefined);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);
  const compact = useMediaQuery('(max-width: 600px), (max-width: 950px) and (max-height: 500px)');
  const [moreOpen, setMoreOpen] = useState(false);
  const moreId = useId();
  const root = useRef<HTMLElement>(null);
  useEffect(() => { root.current?.focus({ preventScroll: true }); }, []);
  const preview = useEditPreview(session.path!, job.id, reload);
  const before = useEditPreview(session.path!, compare ? (job.has_original ? job.id : job.parent_id) : null, reload, job.has_original ? 'original' : 'preview');
  const catalog = session.catalog!;
  const source = catalog.source;
  const sourceAspect = source.width && source.height ? source.width / source.height : undefined;
  const allowFill = !compact && job.tool !== 'extend-vertically';
  const originalAvailable = Boolean(job.has_original || job.parent_id || (job.source_version === source.version && original));
  const sourcePhoto = job.has_original || job.parent_id ? before.image : original;
  const showingBefore = compare && originalAvailable;
  const comparing = showingBefore && sourcePhoto && preview.image;
  const issue = error || session.error || preview.error || (showingBefore && before.error);
  const ordered = catalog.destination === 'review';
  const staffEdit = catalog.destination === 'edited';
  const isGallery = catalog.destination === 'gallery';
  const sourceSize = source.width && source.height ? source.width + ' × ' + source.height : '';
  const size = job.width && job.height ? job.width + ' × ' + job.height : '';
  const smaller = Boolean(source.width && source.height && job.width && job.height && (source.width > job.width || source.height > job.height));
  const unknownSize = !sourceSize || !size;
  const requiresConsent = smaller || ((isGallery || staffEdit) && unknownSize);
  const expired = job.status === 'expired';
  const saved = job.status === 'published';
  const date = job.expires_at && new Date(job.expires_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const canGenerate = catalog.tools.some(canStartEdit);
  const tool = catalog.tools.find(item => item.id === job.tool);
  const styleLabel = editStyleLabel(tool, job.settings);
  const offer = tool?.quota_exhausted && session.offer;
  const hasMore = !expired && (canGenerate || offer);
  const compareLabel = showingBefore ? 'View edited' : 'Compare original';
  const savedLabel = staffEdit ? 'Saved to Edited' : ordered ? 'Ready for staff review' : isGallery ? 'Published to gallery' : 'Saved in Versions';
  const saveLabel = staffEdit ? 'Save to Edited' : ordered ? 'Save for review' : isGallery ? 'Publish to gallery' : 'Save to Versions';
  const status = job.undone_at ? (staffEdit ? 'Previous photo restored' : 'Gallery restored') : saved ? savedLabel : date ? 'Draft until ' + date : 'Private draft';
  const closeButton = <button type="button" className="ai-close-review" onClick={close} aria-label="Close edit review"><X aria-hidden /></button>;
  const changed = async (action: 'publish' | 'undo') => {
    if (privateOnly) return;
    if (await session.update(job, action, confirmed)) { setConfirmed(false); onUpdated(); }
  };
  const download = async () => {
    setDownloading(true); setError('');
    try {
      const blob = await lightboxAiEdits.image(session.path!, job.id, 'download');
      const mime = blob.type.split(';')[0].toLowerCase();
      const extension = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
      saveDownloadBlob(blob, filename.replace(/\.[^.]+$/, '') + '-' + job.tool + '.' + extension);
    }
    catch (cause) { setError(normalizeApiError(cause).message); }
    finally { setDownloading(false); }
  };
  return <section ref={root} tabIndex={-1} className={compact ? 'ai-edit-review ai-review-compact' : 'ai-edit-review'} aria-label="Review AI edit">
    {comparing ? <EditComparison original={sourcePhoto} edited={preview.image} label={editLabels[job.tool]}
      width={job.width} height={job.height} allowFill={allowFill} onError={() => setError('The comparison images could not be displayed.')} />
      : preview.image && <img src={preview.image} alt={editLabels[job.tool] + ' preview'}
        {...reviewPhotoFrame(previewAspect, sourceAspect, allowFill)} onLoad={event => {
          const image = event.currentTarget;
          if (image.naturalHeight) setPreviewAspect(image.naturalWidth / image.naturalHeight);
          setDecoded(true);
        }} onError={() => setError('The photo could not be displayed.')} />}
    {!compact && closeButton}
    <div className="ai-review-toolbar">
      <div className="ai-review-heading">
        <div className="ai-review-description"><strong>{editLabels[job.tool]}</strong><span>{compact && showingBefore ? 'Before and after' : [styleLabel, size, status].filter(Boolean).join(' · ')}</span></div>
        {compact && hasMore && <button type="button" className="ai-review-more" aria-label="More edit actions" aria-expanded={moreOpen}
          aria-controls={moreId} onClick={() => setMoreOpen(!moreOpen)}><Ellipsis aria-hidden /></button>}
        {compact && closeButton}
      </div>
      {job.tool === 'holiday' && job.videoStatus && <SantaVideo sourceId={session.path + '/' + job.id}
        status={job.videoStatus} readOnly={!job.has_download}
        load={signal => lightboxAiEdits.video(session.path!, job.id, signal)} />}
      {issue && <p role="alert">{issue} <button type="button" onClick={() => { setError(''); setReload(n => n + 1); }}>Reload preview</button></p>}
      {(!decoded || (showingBefore && !sourcePhoto)) && !issue && <p role="status"><Loader2 className="animate-spin" aria-hidden />{showingBefore ? 'Loading original…' : 'Loading preview…'}</p>}
      {staffEdit && job.status === 'ready' && <p>Saving replaces the current version in Edited. The photo stays private.</p>}
      {!privateOnly && job.status === 'ready' && requiresConsent && <label className="ai-size-warning"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
        <span>{unknownSize ? (staffEdit ? 'Save with unverified dimensions.' : 'Publish with unverified dimensions.') : 'Use ' + size + ' output. The source is ' + sourceSize + '.'}</span></label>}
      <div className="ai-review-buttons">{originalAvailable && <button type="button" aria-label={compareLabel} aria-pressed={showingBefore} disabled={!decoded} onClick={() => { setError(''); setCompare(!compare); }}>
        <ArrowLeftRight aria-hidden />{compact && !showingBefore ? 'Compare' : compareLabel}</button>}
        {job.has_download && <button type="button" className="ai-review-download" disabled={downloading} onClick={() => void download()} aria-label="Download edited photo"><Download aria-hidden /></button>}
        {!privateOnly && job.status === 'ready' && <button type="button" className="ai-primary" disabled={!decoded || Boolean(preview.error) || session.busy || (requiresConsent && !confirmed)}
          onClick={() => void changed('publish')}>{saveLabel}</button>}
        {!privateOnly && job.can_undo && !job.undone_at && <button type="button" disabled={session.busy} onClick={() => void changed('undo')}>{staffEdit ? 'Undo edit' : 'Undo publish'}</button>}
      </div>
      {hasMore && <div id={moreId} hidden={compact && !moreOpen} className="ai-review-secondary">
        <button type="button" disabled={session.busy || (!offer && !canStartEdit(tool)) || !currentRecipe(job, tool, catalog.scene)}
          onClick={() => { if (offer) { offer(job.tool, job.parent_id, job.settings); return; } if (session.prepareVariation(job)) configure(); else setError('Reopen the source draft to create another variation.'); }}>Try another variation</button>
        <button type="button" disabled={session.busy} onClick={() => { session.changeParent(job); configure(); }}>Edit this result</button>
      </div>}
    </div>
  </section>;
}
