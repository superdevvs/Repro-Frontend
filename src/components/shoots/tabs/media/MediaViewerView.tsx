import { useCallback, useEffect, useRef, useState } from 'react';
import { Heart, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMediaQuery } from '@/hooks/use-media-query';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatViewerFileSize } from './mediaViewerTypes';
import { MediaViewerSlideshow } from './MediaViewerSlideshow';
import { MediaViewerActions, type MediaViewerModel } from './MediaViewerActions';
import { AiEditWorkspace } from './aiEdits/AiEditWorkspace';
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
  const [batchKey, setBatchKey] = useState<string | null>(null);
  const selecting = batchKey === fileKey;
  const changeSelecting = (active: boolean) => { setBatchKey(active ? fileKey : null); setMobileInformationOpen(false); };
  const [aiReview, setAiReview] = useState<{ key: string; id: number } | null>(null);
  const aiReviewId = aiReview?.key === fileKey ? aiReview.id : null;
  const setAiReviewId = useCallback((id: number | null) => setAiReview(id ? { key: fileKey, id } : null), [fileKey]);
  const videoKey = fileKey + ':' + model.videoUrl;
  const [videoMetadata, setVideoMetadata] = useState<{ key: string; seconds: number }>();
  const reviewing = reviewKey === fileKey && viewerMode !== 'slideshow';
  useEffect(() => {
    setReviewKey(null); setBatchKey(null);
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
  return <>
    <Dialog open={isOpen} onOpenChange={next => { if (!next) onClose(); }}>
      <DialogContent className="media-viewer-dialog" style={{ zIndex: 100 }} onKeyDown={event => {
        if (selecting && ['ArrowLeft', 'ArrowRight', '+', '=', '-', '0'].includes(event.key)) event.stopPropagation();
        if ((reviewing || aiReviewId || cancelAreaSelection.current) && ['+', '=', '-', '0'].includes(event.key)) event.stopPropagation();
        if (cancelAreaSelection.current && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) event.stopPropagation();
      }} onEscapeKeyDown={event => {
        if (model.showRequestComposer || model.showRenameComposer) { event.preventDefault(); return; }
        if (cancelAreaSelection.current) { event.preventDefault(); event.stopPropagation(); cancelAreaSelection.current(); return; }
        if (selecting) { event.preventDefault(); event.stopPropagation(); changeSelecting(false); return; }
        if (viewerMode === 'slideshow') { event.preventDefault(); event.stopPropagation(); model.exitSlideshow(); return; }
        if (mobileInformationOpen) { event.preventDefault(); event.stopPropagation(); setMobileInformationOpen(false); return; }
        if (aiReviewId) { event.preventDefault(); event.stopPropagation(); setAiReviewId(null); return; }
        if (reviewing) { event.preventDefault(); event.stopPropagation(); changeReview(false); }
      }}>
        <DialogHeader className="sr-only"><DialogTitle>Media Viewer</DialogTitle><DialogDescription>View and discuss media files for this shoot</DialogDescription></DialogHeader>
        {viewerMode === 'slideshow' && slideshowCurrentFile ? <MediaViewerSlideshow model={model} /> : <div className="media-viewer-shell" data-batch={selecting || undefined}>
          <header className="media-viewer-header">
            <div className="media-viewer-heading">
              <p className="media-viewer-breadcrumb">{shoot?.location?.address || 'Shoot media'}<span>›</span>{currentFile.media_type?.replace(/_/g, ' ') || 'All media'}</p>
              <h2 title={selecting ? undefined : displayFilename}>{selecting ? 'Selected photos' : displayFilename}</h2>
              {!selecting && <p className="media-viewer-metadata"><span>{currentIndex + 1} of {files.length}</span>{currentFile.width && currentFile.height && <span>{currentFile.width} × {currentFile.height}</span>}{!isClient && Boolean(currentFile.fileSize) && <span>{formatViewerFileSize(currentFile.fileSize)}</span>}</p>}
            </div>
            {controlsInHeader && model.isImg && <div className="media-viewer-header-viewing-controls" style={reviewing || aiReviewId ? { visibility: 'hidden' } : undefined}><MediaViewerZoomControls model={model} inline /></div>}
            <div className="media-viewer-header-controls">
              <MediaViewerEnhance model={model} reviewing={reviewing} onReviewChange={changeReview} buttonRef={enhanceButton}
                videoDuration={videoMetadata?.key === videoKey ? videoMetadata.seconds : undefined} />
              {model.canInteractSingleMedia && model.onToggleFavorite && <Button variant="ghost" size="icon" className={`media-viewer-icon-button ${currentFile.is_favorite ? 'media-viewer-liked' : ''}`} onClick={() => model.onToggleFavorite?.(currentFile.id)} aria-label={currentFile.is_favorite ? 'Unlike image' : 'Like image'} aria-pressed={Boolean(currentFile.is_favorite)}><Heart className={currentFile.is_favorite ? 'fill-current' : ''} /></Button>}
              <MediaViewerActions model={model} />
              <Button variant="ghost" size="icon" className="media-viewer-icon-button" onClick={onClose} aria-label="Close media viewer"><X /></Button>
            </div>
          </header>
          <AiEditWorkspace key={fileKey} model={model} authenticated={Boolean(user?.id && !impersonated)} canEditRaw={['admin', 'superadmin', 'super_admin', 'editing_manager'].includes(role)} controlsInHeader={controlsInHeader} enhancementReview={reviewing}
            selecting={selecting} changeSelecting={changeSelecting} reviewId={aiReviewId} setReviewId={setAiReviewId} mobileOpen={mobileInformationOpen} setMobileOpen={setMobileInformationOpen} cancelAreaSelection={cancelAreaSelection}
            onBatchPhoto={(file, jobId) => {
              changeSelecting(false);
              if (jobId) setAiReview({ key: keyFor(file), id: jobId });
              model.onIndexChange(files.findIndex(candidate => candidate.id === file.id)); model.setZoom(1);
            }}
            onVideoDurationChange={seconds => setVideoMetadata({ key: videoKey, seconds })} />
          <footer className="media-viewer-keyboard-hint">{reviewing ? '← → to navigate · Esc to close review' : '← → to navigate · + − to zoom · Esc to close'}</footer>
        </div>}
      </DialogContent>
    </Dialog>
    <MediaViewerComposers model={model} />
  </>;
}
