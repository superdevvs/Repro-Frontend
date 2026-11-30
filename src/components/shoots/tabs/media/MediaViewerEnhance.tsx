import { useEffect, useRef, useState } from 'react';
import { Loader2, Sparkle, Star } from 'lucide-react';
import { useAuth } from '@/components/auth/AuthProvider';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { normalizeApiError } from '@/services/apiError';
import { openMediaVersions } from '@/services/mediaVersions';
import { BRAND_EMAIL } from '@/config/brand';
import { isRawFile } from '@/services/rawPreviewService';
import type { MediaViewerModel } from './MediaViewerActions';
import { MediaEnhancementReview } from './MediaEnhancementReview';
import { enhancementInProgress, useMediaEnhancement } from './useMediaEnhancement';
import './mediaEnhance.css';

export function MediaViewerEnhance({ model }: { model: MediaViewerModel }) {
  const { user, role } = useAuth();
  const file = model.currentFile;
  const shootId = model.shoot?.id ?? file.shoot_id;
  const supported = model.isVid || model.isImg || isRawFile(file.filename);
  if (!user?.id || !shootId || !supported || file.is_hidden || file.uses_watermark || file.can_interact === false || file.media_type === 'floorplan') return null;
  return <EnhanceAction key={[user.id, role, shootId, file.id, file.content_version].join(':')} model={model} shootId={shootId} />;
}

function EnhanceAction({ model, shootId }: { model: MediaViewerModel; shootId: string | number }) {
  const file = model.currentFile;
  const path = `/shoots/${encodeURIComponent(shootId)}/files/${encodeURIComponent(file.id)}/enhancement`;
  const { state, pendingAction, error, mutate, refresh } = useMediaEnhancement(path);
  const [panel, setPanel] = useState<'review' | 'upgrade' | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const savedId = useRef<number | null>(null);
  const job = state?.job;
  const onShootUpdate = model.onShootUpdate;
  useEffect(() => {
    if (job?.status === 'applied' && state?.destination === 'version' && savedId.current !== job.id) {
      savedId.current = job.id;
      onShootUpdate?.();
    }
  }, [job?.id, job?.status, state?.destination, onShootUpdate]);
  if (!state?.kind && !error) return null;
  const reviewable = job?.status === 'ready' || job?.status === 'applied' || job?.status === 'applying';
  const pending = enhancementInProgress(state);
  const exhausted = !state?.pro && state?.remaining === 0;
  const unavailable = Boolean(state && !state.enabled);
  const needsReview = job?.status === 'failed' && job.can_retry === false;
  const label = reviewable ? (job.status === 'applying' ? 'Preparing…' : 'Review enhancement')
    : pending || pendingAction ? 'Enhancing…' : needsReview ? 'Needs review' : job?.status === 'failed' ? 'Retry enhance' : 'Enhance';
  const count = state?.pro ? 'Included in Pro' : state?.limit != null ? `${state.remaining}/${state.limit} remaining` : 'Check availability';
  const explanation = unavailable ? (state?.kind === 'video' ? 'Video enhancement is coming soon.' : 'Photo enhancement is unavailable.')
    : (job?.error || error || (exhausted && !reviewable ? 'View Pro plans' : undefined));
  const closePanel = () => { setPanel(null); button.current?.focus(); };
  const activate = async () => {
    if (!state || error) { refresh(); return; }
    if (reviewable) { setPanel('review'); return; }
    if (exhausted) { setPanel('upgrade'); return; }
    try { await mutate(); }
    catch (cause) { model.toast({ title: 'Enhancement could not start', description: normalizeApiError(cause).message, variant: 'destructive' }); }
  };
  const plansUrl = model.isClient ? '/listing-studio?tab=billing' : `mailto:${BRAND_EMAIL}?subject=Enhance%20Pro%20access`;
  return <>
    <button ref={button} type="button" className="media-enhance-button"
      disabled={unavailable || needsReview || pendingAction || (pending && !reviewable)} title={explanation}
      aria-label={[label, count, 'Pro', explanation].filter(Boolean).join(', ')} onClick={() => void activate()}>
      <span className="media-enhance-glyph" aria-hidden="true">{pending || pendingAction ? <Loader2 className="animate-spin" /> : <Sparkle fill="currentColor" />}</span>
      <span className="media-enhance-caption"><strong>{label === 'Review enhancement' ? <>Review<span className="media-enhance-long-label"> enhancement</span></> : label}</strong><small>{count}</small></span>
      <span className="media-enhance-pro"><Star aria-hidden="true" fill="currentColor" />Pro</span>
    </button>
    {panel === 'review' && state?.job && reviewable && <MediaEnhancementReview path={path} state={state} filename={model.displayFilename}
      original={(model.isVid ? model.videoUrl : model.imageUrl || model.previewImageUrl) || ''} busy={pendingAction} onApply={mutate}
      onClose={closePanel} onVersions={() => { closePanel(); model.onClose(); openMediaVersions({ shootId, fileId: file.id, name: model.displayFilename, mediaType: model.isVid ? 'video' : 'image' }); }} />}
    {panel === 'upgrade' && <Dialog open onOpenChange={open => { if (!open) closePanel(); }}>
      <DialogContent className="media-viewer-composer-dialog" onKeyDown={event => event.stopPropagation()} onEscapeKeyDown={event => event.stopPropagation()}>
        <DialogHeader><DialogTitle>Upgrade to Pro</DialogTitle><DialogDescription>You’ve used your {state?.limit} free {state?.kind === 'video' ? 'video enhancement' : 'photo enhancements'}. Continue enhancing with a Listing Studio Pro or Studio plan.</DialogDescription></DialogHeader>
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={closePanel}>Close</Button><Button asChild><a href={plansUrl}>{model.isClient ? 'View plans' : 'Contact support'}</a></Button></div>
      </DialogContent>
    </Dialog>}
  </>;
}
