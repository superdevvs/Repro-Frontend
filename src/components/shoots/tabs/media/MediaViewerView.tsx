import { useCallback, useEffect, useRef, useState } from 'react';
import { Heart, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMediaQuery } from '@/hooks/use-media-query';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatViewerFileSize } from './mediaViewerTypes';
import { MediaViewerSlideshow } from './MediaViewerSlideshow';
import { MediaViewerActions, type MediaViewerModel } from './MediaViewerActions';
import { AiEditWorkspace } from './aiEdits/AiEditWorkspace';
import { GenerationLimitScope } from './aiEdits/GenerationLimitScope';
import { EditActivityScope } from './aiEdits/EditActivityScope';
import { aiEditPath } from './aiEdits/aiEditPath';
import { BatchEditWorkspace, type BatchSeed, type BatchView } from './aiEdits/BatchEditWorkspace';
import { useAuth } from '@/components/auth/AuthProvider';
import { getImpersonatedUserId } from '@/services/api';
import { MediaViewerComposers } from './MediaViewerComposers';
import { MediaViewerZoomControls } from './MediaViewerControls';
import { MediaViewerEnhance } from './MediaViewerEnhance';
import './mediaViewerGlass.css';

export function MediaViewerView({ model }: { model: MediaViewerModel }) {
  const { isOpen, onClose, currentFile, displayFilename, currentIndex, files, shoot, isClient, viewerMode, slideshowCurrentFile } = model;
  const [mobileInformationOpen, setMobileInformationOpen] = useState(false);
  const cancelAreaSelection = useRef<(() => void) | null>(null);
  const enhanceButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const [reviewKey, setReviewKey] = useState<string | null>(null);
  const { user, role } = useAuth();
  const impersonated = getImpersonatedUserId();
  const keyFor = (file: MediaViewerModel['currentFile']) => [user?.id, role, impersonated, shoot?.id ?? file.shoot_id, file.id, file.content_version].join(':');
  const fileKey = keyFor(currentFile);
  const photoKey = [fileKey, model.sourceTab, model.stackFileIds?.join(',')].join(':');
  const [enhancement, setEnhancement] = useState<{ key: string; label: string } | null>(null);
  const reportEnhancing = useCallback((label: string | null) => {
    setEnhancement(current => label ? { key: photoKey, label } : current?.key === photoKey ? null : current);
  }, [photoKey]);
  const scope = [user?.id, role, impersonated, shoot?.id ?? currentFile.shoot_id, model.sourceTab, viewerMode].join(':');
  const [selectionSession, setSelectionSession] = useState<{ scope: string; seed: BatchSeed }>();
  const batchSeed = isOpen && selectionSession?.scope === scope ? selectionSession.seed : undefined;
  const closePanel = useCallback(() => setMobileInformationOpen(false), []);
  const returnToPanel = useCallback(() => {
    if (window.matchMedia?.('(max-width: 600px), (max-width: 950px) and (max-height: 500px)').matches) setMobileInformationOpen(true);
  }, []);
  const exitSelection = () => { setSelectionSession(undefined); closePanel(); };
  useEffect(() => { setSelectionSession(undefined); }, [isOpen, scope]);
  const [aiReview, setAiReview] = useState<{ key: string; id: number } | null>(null);
  const aiReviewId = aiReview?.key === fileKey ? aiReview.id : null;
  const setAiReviewId = useCallback((id: number | null) => setAiReview(id ? { key: fileKey, id } : null), [fileKey]);
  const videoKey = fileKey + ':' + model.videoUrl;
  const [videoMetadata, setVideoMetadata] = useState<{ key: string; seconds: number }>();
  const reviewing = reviewKey === fileKey && viewerMode !== 'slideshow';
  useEffect(() => {
    setReviewKey(null);
    setAiReview(previous => isOpen && viewerMode !== 'slideshow' && previous?.key === fileKey ? previous : null);
  }, [fileKey, viewerMode, isOpen]);
  const changeReview = useCallback((open: boolean) => {
    setReviewKey(open ? fileKey : null);
    returnFocus.current = !open;
  }, [fileKey]);
  useEffect(() => {
    if (!reviewing && returnFocus.current) {
      returnFocus.current = false;
      enhanceButton.current?.focus({ preventScroll: true });
    }
  }, [reviewing]);
  const controlsInHeader = useMediaQuery('(min-width: 1001px)');
  const authenticated = Boolean(user?.id && !impersonated);
  const canEditRaw = ['admin', 'superadmin', 'super_admin', 'editing_manager'].includes(role);
  const viewer = (batch?: BatchView) => <AiEditWorkspace key={photoKey} model={model} authenticated={authenticated} canEditRaw={canEditRaw} enhancementLabel={enhancement?.key === photoKey ? enhancement.label : undefined}
    controlsInHeader={controlsInHeader} enhancementReview={reviewing} batch={batch}
    onStartSelecting={seed => { setSelectionSession({ scope, seed }); closePanel(); }}
    reviewId={aiReviewId} setReviewId={setAiReviewId} mobileOpen={mobileInformationOpen} setMobileOpen={setMobileInformationOpen}
    cancelAreaSelection={cancelAreaSelection} onVideoDurationChange={seconds => setVideoMetadata({ key: videoKey, seconds })} />;
  return <>
    <Dialog open={isOpen} onOpenChange={next => { if (!next) onClose(); }}>
      <DialogContent className="media-viewer-dialog" style={{ zIndex: 100 }} onKeyDown={event => {
        if ((reviewing || aiReviewId || cancelAreaSelection.current) && ['+', '=', '-', '0'].includes(event.key)) event.stopPropagation();
        if (cancelAreaSelection.current && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) event.stopPropagation();
      }} onEscapeKeyDown={event => {
        if (model.showRequestComposer || model.showRenameComposer) { event.preventDefault(); return; }
        if (cancelAreaSelection.current) { event.preventDefault(); event.stopPropagation(); cancelAreaSelection.current(); return; }
        if (viewerMode === 'slideshow') { event.preventDefault(); event.stopPropagation(); model.exitSlideshow(); return; }
        if (mobileInformationOpen) { event.preventDefault(); event.stopPropagation(); setMobileInformationOpen(false); return; }
        if (aiReviewId) { event.preventDefault(); event.stopPropagation(); setAiReviewId(null); return; }
        if (reviewing) { event.preventDefault(); event.stopPropagation(); changeReview(false); return; }
        if (batchSeed) { event.preventDefault(); event.stopPropagation(); exitSelection(); }
      }}>
        <DialogHeader className="sr-only"><DialogTitle>Media Viewer</DialogTitle><DialogDescription>View and discuss media files for this shoot</DialogDescription></DialogHeader>
        {viewerMode === 'slideshow' && slideshowCurrentFile ? <MediaViewerSlideshow model={model} /> : <GenerationLimitScope key={scope} clientId={authenticated && role === 'client' ? String(user!.id) : undefined}><EditActivityScope path={aiEditPath(model, authenticated, canEditRaw)}><div className="media-viewer-shell">
          <header className="media-viewer-header">
            <div className="media-viewer-heading">
              <p className="media-viewer-breadcrumb">{shoot?.location?.address || 'Shoot media'}<span>›</span>{currentFile.media_type?.replace(/_/g, ' ') || 'All media'}</p>
              <h2 title={displayFilename}>{displayFilename}</h2>
              <p className="media-viewer-metadata"><span>{currentIndex + 1} of {files.length}</span>{currentFile.width && currentFile.height && <span>{currentFile.width} × {currentFile.height}</span>}{!isClient && Boolean(currentFile.fileSize) && <span>{formatViewerFileSize(currentFile.fileSize)}</span>}</p>
            </div>
            {controlsInHeader && model.isImg && <div className="media-viewer-header-viewing-controls" style={reviewing || aiReviewId ? { visibility: 'hidden' } : undefined}><MediaViewerZoomControls model={model} inline /></div>}
            <div className="media-viewer-header-controls">
              <MediaViewerEnhance model={model} reviewing={reviewing} onReviewChange={changeReview} onPhotoWorking={reportEnhancing} buttonRef={enhanceButton}
                videoDuration={videoMetadata?.key === videoKey ? videoMetadata.seconds : undefined} />
              {model.canInteractSingleMedia && model.onToggleFavorite && <Button variant="ghost" size="icon" className={`media-viewer-icon-button ${currentFile.is_favorite ? 'media-viewer-liked' : ''}`} onClick={() => model.onToggleFavorite?.(currentFile.id)} aria-label={currentFile.is_favorite ? 'Unlike image' : 'Like image'} aria-pressed={Boolean(currentFile.is_favorite)}><Heart className={currentFile.is_favorite ? 'fill-current' : ''} /></Button>}
              <MediaViewerActions model={model} />
              <Button variant="ghost" size="icon" className="media-viewer-icon-button" onClick={onClose} aria-label="Close media viewer"><X /></Button>
            </div>
          </header>
          {batchSeed ? <BatchEditWorkspace seed={batchSeed} model={model} pathFor={file => aiEditPath(model, authenticated, canEditRaw, file)}
            cancelAreaSelection={cancelAreaSelection} closePanel={closePanel} returnToPanel={returnToPanel} onExit={exitSelection}>
            {viewer}
          </BatchEditWorkspace> : viewer()}
          <footer className="media-viewer-keyboard-hint">{reviewing ? '← → to navigate · Esc to close review' : '← → to navigate · + − to zoom · Esc to close'}</footer>
        </div></EditActivityScope></GenerationLimitScope>}
      </DialogContent>
    </Dialog>
    <MediaViewerComposers model={model} />
  </>;
}
