import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Eye, Loader2, Sparkle, Star } from 'lucide-react';
import { useAuth } from '@/components/auth/AuthProvider';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { normalizeApiError } from '@/services/apiError';
import { openMediaVersions } from '@/services/mediaVersions';
import { BRAND_EMAIL } from '@/config/brand';
import { isOriginalRawPhoto } from './rawPhotoStacks';
import { isRawFile } from '@/services/rawPreviewService';
import type { MediaViewerModel } from './MediaViewerActions';
import { MediaEnhancementReview } from './MediaEnhancementReview';
import { enhancementInProgress, useMediaEnhancement } from './useMediaEnhancement';
import { isFreeGenerationLimit, useGenerationLimit } from './aiEdits/useGenerationLimit';
import { useEditTask } from './aiEdits/useEditActivity';
import './mediaEnhance.css';

type Props = {
  model: MediaViewerModel;
  reviewing: boolean;
  onReviewChange: (open: boolean) => void;
  onPhotoWorking: (active: boolean) => void;
  buttonRef: RefObject<HTMLButtonElement>;
  videoDuration?: number;
};

export function MediaViewerEnhance(props: Props) {
  const { model } = props;
  const { user, role } = useAuth();
  const file = model.currentFile;
  const shootId = model.shoot?.id ?? file.shoot_id;
  const stage = file.workflowStage?.toLowerCase();
  const type = file.media_type?.toLowerCase();
  const rawPhoto = model.sourceTab !== 'edited' && (model.isImg || isRawFile(file.filename))
    && isOriginalRawPhoto(file)
    && (stage === 'todo' || model.sourceTab === 'uploaded' || type === 'raw' || isRawFile(file.filename));
  if (!user?.id || !shootId || (!model.isVid && !rawPhoto) || file.is_hidden || file.is_client_hidden || file.uses_watermark || file.can_interact === false || type === 'floorplan') return null;
  return <EnhanceAction key={[user.id, role, shootId, file.id, file.content_version, model.isVid, model.stackFileIds?.join(',')].join(':')} {...props} shootId={shootId} />;
}

function EnhanceAction({ model, shootId, reviewing, onReviewChange, onPhotoWorking, buttonRef, videoDuration }: Props & { shootId: string | number }) {
  const file = model.currentFile;
  const path = `/shoots/${encodeURIComponent(shootId)}/files/${encodeURIComponent(file.id)}/enhancement`;
  const { state, pendingAction, error, mutate, refresh } = useMediaEnhancement(path, model.isVid ? undefined : model.stackFileIds);
  const showLimit = useGenerationLimit();
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const savedId = useRef<number | null>(null);
  const job = state?.job;
  const generatingPhoto = !error && state?.kind === 'photo' && (job?.status === 'pending' || job?.status === 'processing');
  useLayoutEffect(() => {
    if (!generatingPhoto) return;
    onPhotoWorking(true);
    return () => onPhotoWorking(false);
  }, [generatingPhoto, onPhotoWorking]);
  useEditTask(pendingAction || enhancementInProgress(state));
  const onShootUpdate = model.onShootUpdate;
  useEffect(() => {
    if (job?.status === 'applied' && state?.destination === 'version' && savedId.current !== job.id) {
      savedId.current = job.id;
      onShootUpdate?.();
    }
  }, [job?.id, job?.status, state?.destination, onShootUpdate]);
  const reviewable = job?.status === 'ready' || job?.status === 'applied' || job?.status === 'applying';
  useEffect(() => {
    if (reviewing && !reviewable) onReviewChange(false);
  }, [reviewing, reviewable, onReviewChange]);
  if (!state?.kind && !error) return null;
  const pending = enhancementInProgress(state);
  const exhausted = !state?.pro && state?.remaining === 0;
  const unavailable = Boolean(state && !state.enabled);
  const needsReview = job?.status === 'failed' && job.can_retry === false;
  const maxSeconds = state?.kind === 'video' ? state.max_duration_seconds ?? 0 : 0;
  const durationLimit = maxSeconds > 0
    ? (maxSeconds % 60 === 0 ? `${maxSeconds / 60} min max` : `${maxSeconds} sec max`)
    : undefined;
  const exceedsDuration = maxSeconds > 0 && videoDuration != null && Number.isFinite(videoDuration) && videoDuration > maxSeconds;
  const tooLong = exceedsDuration && !reviewable && !pending && !pendingAction && !unavailable && !needsReview && !exhausted && !error;
  const photoReady = state?.kind === 'photo' && reviewable;
  const photoWorking = state?.kind === 'photo' && !reviewable && (pending || pendingAction);
  const phase = job?.phase ?? (job?.status === 'pending' ? 'queued' : undefined);
  const progress = error ? 'Reconnecting…' : phase === 'queued' ? 'Queued for editing'
    : phase === 'merging' ? 'Merging exposures…' : phase === 'enhancing' ? 'Enhancing photo…'
    : pendingAction && !job ? 'Starting enhancement…' : 'Editing photo…';
  const label = error ? 'Check status' : photoReady ? 'View edited' : reviewable ? (job.status === 'applying' ? 'Preparing…' : 'Review enhancement')
    : photoWorking && phase === 'queued' ? 'Queued' : photoWorking && phase === 'merging' ? 'Merging…'
    : pending || pendingAction ? 'Enhancing…' : needsReview ? 'Needs review' : tooLong ? 'Video too long' : job?.status === 'failed' ? 'Retry enhance' : 'Enhance';
  const count = state?.pro ? 'Included in Pro' : state?.limit != null ? `${state.remaining}/${state.limit} remaining` : 'Check availability';
  const explanation = unavailable ? (state?.kind === 'video' ? 'Video enhancement is coming soon.' : 'Photo enhancement is unavailable.')
    : (job?.error || error || (exhausted && !reviewable ? 'View Pro plans' : undefined));
  const closeUpgrade = () => { setUpgradeOpen(false); buttonRef.current?.focus(); };
  const openOptions = () => {
    if (state?.billing?.plan === 'free' && showLimit) showLimit({ feature: model.isVid ? 'video-enhance' : 'photo-enhance' });
    else setUpgradeOpen(true);
  };
  const activate = async () => {
    if (!state || error) { refresh(); return; }
    if (reviewable) { onReviewChange(!reviewing); return; }
    if (exhausted) { openOptions(); return; }
    try { await mutate(); }
    catch (cause) {
      if (showLimit && isFreeGenerationLimit(cause)) { showLimit({ feature: model.isVid ? 'video-enhance' : 'photo-enhance' }); return; }
      model.toast({ title: 'Enhancement could not start', description: normalizeApiError(cause).message, variant: 'destructive' });
    }
  };
  const plansUrl = model.isClient ? '/listing-studio?tab=billing' : `mailto:${BRAND_EMAIL}?subject=Enhance%20Pro%20access`;
  const action = <button ref={buttonRef} type="button" className="media-enhance-button" aria-expanded={reviewable ? reviewing : undefined}
      disabled={pendingAction || (!error && (unavailable || needsReview || (pending && !reviewable) || tooLong))} title={explanation}
      aria-label={[label, count, durationLimit, 'Pro', explanation].filter(Boolean).join(', ')} onClick={() => void activate()}>
      <span className="media-enhance-glyph" aria-hidden="true">{!error && (pending || pendingAction) ? <Loader2 className="animate-spin" /> : photoReady ? <Eye /> : <Sparkle fill="currentColor" />}</span>
      <span className="media-enhance-caption"><strong>{label === 'Review enhancement' ? <>Review<span className="media-enhance-long-label"> enhancement</span></> : label}</strong><small>{count}</small>{durationLimit && <small>{durationLimit}</small>}</span>
      <span className="media-enhance-pro"><Star aria-hidden="true" fill="currentColor" />Pro</span>
    </button>;
  const stage = model.viewerStageRef.current;
  return <>
    {photoReady ? (!reviewing && stage && createPortal(<div className="media-enhance-photo-overlay">{action}</div>, stage)) : action}
    {photoWorking && stage && createPortal(<div className="media-enhance-photo-overlay media-enhance-working" data-reconnecting={Boolean(error)} role="status">
      <Sparkle aria-hidden="true" /> {progress}
    </div>, stage)}
    {reviewing && state?.job && reviewable && stage && createPortal(<MediaEnhancementReview path={path} state={state} filename={model.displayFilename}
      original={(model.isVid ? model.videoUrl : model.imageUrl || model.previewImageUrl) || ''} busy={pendingAction} onApply={mutate}
      originalAspect={model.imageElement?.naturalHeight ? model.imageElement.naturalWidth / model.imageElement.naturalHeight : file.width && file.height ? file.width / file.height : undefined}
      onClose={() => onReviewChange(false)} onVersions={() => { model.onClose(); openMediaVersions({ shootId, fileId: state.job?.shoot_file_id ?? file.id, name: model.displayFilename, mediaType: model.isVid ? 'video' : 'image' }); }} />, stage)}
    {upgradeOpen && <Dialog open onOpenChange={open => { if (!open) closeUpgrade(); }}>
      <DialogContent className="media-viewer-composer-dialog" onKeyDown={event => event.stopPropagation()} onEscapeKeyDown={event => event.stopPropagation()}>
        <DialogHeader><DialogTitle>Upgrade to Pro</DialogTitle><DialogDescription>You’ve used your {state?.limit} free {state?.kind === 'video' ? 'video enhancement' : 'photo enhancements'}. Continue enhancing with a Listing Studio Pro or Studio plan.</DialogDescription></DialogHeader>
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={closeUpgrade}>Close</Button><Button asChild><a href={plansUrl}>{model.isClient ? 'View plans' : 'Contact support'}</a></Button></div>
      </DialogContent>
    </Dialog>}
  </>;
}
